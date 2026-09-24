/**
 * Resolver a ação de verdade — pedido 2 do Will, cobrado na primeira rodada da
 * 0.4.0: *"A tela de assistant não me permite 'resolver' a spell/habilidade."*
 *
 * PRINCÍPIO (R5): o módulo NÃO rola dados, não calcula cura e não inventa DC.
 * Quem faz isso é o Pathfinder 2e, que já faz bem. O que faltava era o encanamento:
 * marcar os alvos escolhidos no painel e acionar o caminho certo do sistema.
 *
 * Por que uma CASCATA de vias e não uma chamada só: o PF2e mudou de casa três
 * vezes em poucas versões — algumas ações viraram entradas em `game.pf2e.actions`,
 * outras continuam como item na ficha, outras ainda como macro de compêndio. Em
 * vez de apostar numa e quebrar na próxima atualização, cada entrada do catálogo
 * declara a ordem das vias e o motor usa a primeira que existir NESTA instalação.
 * `TrovadorAssistant.probe()` imprime, por ação, quais vias respondem aqui.
 */

import { log } from "../../core/constants.js";

/**
 * A ação registrada no sistema, aceitando as duas formas que o PF2e já usou:
 * coleção com `.get(slug)` e objeto com funções em camelCase.
 */
export function acaoDoSistema(slug) {
  const registro = game.pf2e?.actions;
  if (!registro || !slug) return null;
  try {
    if (typeof registro.get === "function") {
      const achada = registro.get(slug);
      if (achada) return achada;
    }
  } catch { /* coleção sem esse slug */ }
  const camel = slug.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  const achada = registro[camel] ?? registro[slug];
  if (typeof achada === "function") return { use: (opcoes) => achada(opcoes), _fn: true };
  if (achada && typeof achada.use === "function") return achada;
  return null;
}

/** O item da ficha que corresponde ao `match` do catálogo. */
export function itemDaAcao(ator, match) {
  const slugs = match?.slugs ?? [];
  if (!ator || !slugs.length) return null;
  const tipos = match.itemTypes?.length ? match.itemTypes : ["action", "feat", "spell"];
  for (const tipo of tipos) {
    const achado = (ator.itemTypes?.[tipo] ?? []).find((i) => slugs.includes(i.slug));
    if (achado) return achado;
  }
  return null;
}

const VIAS = {
  /** Ação registrada no sistema — o caminho preferido quando existe. */
  "system-action": async (ator, spec, res) => {
    const acao = acaoDoSistema(res.action ?? spec.match?.slugs?.[0]);
    if (!acao) return undefined;
    const opcoes = { actors: [ator], ...(res.options ?? {}) };
    return (await acao.use(opcoes)) ?? true;
  },

  /** O item na ficha: `use()` quando ele sabe se usar, senão o card de chat. */
  item: async (ator, spec) => {
    const item = itemDaAcao(ator, spec.match);
    if (!item) return undefined;
    if (typeof item.use === "function") return (await item.use()) ?? true;
    if (typeof item.toMessage === "function") return (await item.toMessage()) ?? true;
    return undefined;
  },

  /** Magia: passa pela entrada de conjuração, para gastar slot e rank certos. */
  spell: async (ator, spec, res) => {
    const magia = (ator.itemTypes?.spell ?? [])
      .find((s) => (spec.match?.slugs ?? []).includes(s.slug));
    if (!magia) return undefined;
    const entrada = magia.spellcasting ?? magia.parentItem ?? null;
    if (entrada && typeof entrada.cast === "function") {
      return (await entrada.cast(magia, { message: true, ...(res.options ?? {}) })) ?? true;
    }
    if (typeof magia.toMessage === "function") return (await magia.toMessage()) ?? true;
    return undefined;
  },

  /** Macro de compêndio — como várias ações do PF2e ainda são distribuídas. */
  macro: async (ator, spec, res, alvos) => {
    if (!res.macroUuid) return undefined;
    const macro = await fromUuid(res.macroUuid);
    if (!macro?.execute) return undefined;
    return (await macro.execute({ actor: ator, token: alvos?.[0]?.token ?? null })) ?? true;
  },
};

export const VIAS_CONHECIDAS = Object.keys(VIAS);

/**
 * Espera o CARD DE RESULTADO da ação chegar ao chat.
 *
 * Decisão do Will (0.8.0): a imunidade nasce quando os dados caem na mesa, não
 * quando o diálogo abre. O `treatWounds()` do sistema abre uma janela e retorna
 * na hora — se a imunidade nascesse aí, cancelar o diálogo deixaria o paciente
 * bloqueado sem ter sido tratado.
 *
 * O que conta como resultado: uma mensagem DESTE ator, DESTA ação, **com
 * rolagem**. A exigência de rolagem não é detalhe: o `announce` da Medicina de
 * Batalha manda um card do próprio feat instantes antes, e sem esse filtro ele
 * seria confundido com o resultado.
 *
 * Se nada chegar dentro do prazo, devolve null — e quem chamou NÃO aplica
 * imunidade. Silêncio é "não aconteceu", nunca "aconteceu".
 */
export function escutarResultado(ator, spec, { timeoutMs = 120000 } = {}) {
  const slugs = new Set([
    ...(spec.match?.slugs ?? []),
    spec.resolution?.action,
  ].filter(Boolean));

  const combina = (msg) => {
    try {
      const doAtor = msg.actor?.id ?? ChatMessage.getSpeakerActor?.(msg.speaker ?? {})?.id ?? null;
      if (doAtor && ator?.id && doAtor !== ator.id) return false;

      const temRolagem = (msg.rolls?.length ?? 0) > 0 || msg.isRoll === true;
      if (!temRolagem) return false;

      const pf2e = msg.flags?.pf2e ?? {};
      const daOrigem = pf2e.origin?.uuid ? fromUuidSync(pf2e.origin.uuid)?.slug : null;
      if (daOrigem && slugs.has(daOrigem)) return true;

      // O Tratar Ferimentos rola uma perícia e marca a ação nas roll options.
      const opcoes = pf2e.context?.options ?? [];
      return opcoes.some((o) => o.startsWith("action:") && slugs.has(o.slice("action:".length)));
    } catch { return false; }
  };

  return new Promise((resolve) => {
    let id = null;
    const relogio = setTimeout(() => {
      if (id !== null) Hooks.off("createChatMessage", id);
      log.warn(`${spec.id}: nenhum resultado em ${Math.round(timeoutMs / 1000)}s — imunidade NÃO aplicada`);
      resolve(null);
    }, timeoutMs);

    id = Hooks.on("createChatMessage", (msg) => {
      if (!combina(msg)) return;
      clearTimeout(relogio);
      Hooks.off("createChatMessage", id);
      log.info(`${spec.id}: resultado no chat — imunidade pode nascer`);
      resolve(msg);
    });
  });
}

/**
 * Marca os alvos escolhidos no painel. É o que todo fluxo do PF2e lê.
 *
 * ACHADO DO TESTE DA 0.5.0: `game.user.updateTokenTargets` NÃO EXISTE mais no
 * Foundry 14 — o console cuspia "is not a function" a cada resolução, e as
 * ações rodavam sem alvo nenhum. Agora o caminho principal é `token.setTarget`,
 * que é API de placeable e não mudou, e a função antiga fica só como atalho
 * para instalações mais velhas.
 */
function marcarAlvos(alvos) {
  const tokens = alvos.map((a) => canvas?.tokens?.get(a.tokenId)).filter(Boolean);
  if (!tokens.length) return false;

  try {
    if (typeof game.user.updateTokenTargets === "function") {
      game.user.updateTokenTargets(tokens.map((t) => t.id));
      return true;
    }
  } catch { /* cai no caminho de baixo */ }

  try {
    // Copiar antes de mexer: `game.user.targets` muda enquanto é percorrido.
    for (const antigo of [...(game.user.targets ?? [])]) {
      antigo.setTarget(false, { user: game.user, releaseOthers: false, groupSelection: true });
    }
    for (const token of tokens) {
      token.setTarget(true, { user: game.user, releaseOthers: false, groupSelection: true });
    }
    game.user.broadcastActivity?.({ targets: tokens.map((t) => t.id) });
    return true;
  } catch (err) {
    log.warn("não consegui marcar os alvos:", err?.message ?? err);
    return false;
  }
}

/**
 * Executa a ação. Devolve `{via, resultado}` da primeira via que respondeu, ou
 * `null` quando NENHUMA respondeu — e nesse caso quem chamou tem de dizer isso
 * ao jogador, nunca fingir que resolveu.
 *
 * Os alvos ficam marcados depois da chamada, de propósito: o jogador vê em quem
 * a ação caiu, e um passo seguinte feito à mão (aplicar dano, rolar de novo)
 * encontra a mesma seleção.
 */
export async function resolverAcao(ator, spec, alvos = []) {
  const res = spec?.resolution ?? {};
  if (res.mode === "manual") return { via: "manual", resultado: null };

  if (alvos.length) marcarAlvos(alvos);

  // `announce`: manda o card do item ANTES de resolver. Existe por causa da
  // Medicina de Batalha, que resolve pelo fluxo do Tratar Ferimentos — sem o
  // card, o chat mostraria "Treat Wounds" e ninguém saberia que foi a Medicina
  // de Batalha. Falhar aqui não impede a resolução: é enfeite, não mecânica.
  if (res.announce) {
    try {
      const item = itemDaAcao(ator, spec.match);
      if (item?.toMessage) await item.toMessage();
    } catch (err) {
      log.warn(`announce de ${spec.id} falhou:`, err?.message ?? err);
    }
  }

  // O ouvinte entra DEPOIS do `announce` (senão o card do anúncio passaria por
  // resultado) e ANTES da via (senão a rolagem poderia acontecer antes dele).
  const aguardando = res.cooldownOn === "result"
    ? escutarResultado(ator, spec, { timeoutMs: (res.resultTimeout ?? 120) * 1000 })
    : null;

  const ordem = res.via?.length ? res.via : ["system-action", "item", "spell", "macro"];
  for (const via of ordem) {
    const fn = VIAS[via];
    if (!fn) { log.warn(`via "${via}" não existe (ação ${spec.id})`); continue; }
    try {
      const resultado = await fn(ator, spec, res, alvos);
      if (resultado !== undefined) {
        log.info(`${spec.id} resolvido pela via "${via}"`);
        return { via, resultado, aguardando };
      }
    } catch (err) {
      log.error(`via "${via}" falhou em ${spec.id}:`, err?.message ?? err);
      throw err;
    }
  }
  log.warn(`nenhuma via resolveu ${spec.id} — vias tentadas: ${ordem.join(", ")}`);
  return null;
}

/**
 * Diagnóstico: quais vias existem NESTA instalação, por ação do catálogo.
 * Serve para eu saber o que a máquina do Will tem, em vez de adivinhar.
 */
export function sondar(ator, spec) {
  const res = spec?.resolution ?? {};
  const ordem = res.via?.length ? res.via : VIAS_CONHECIDAS;
  const disponiveis = [];
  if (ordem.includes("system-action") && acaoDoSistema(res.action ?? spec.match?.slugs?.[0])) {
    disponiveis.push("system-action");
  }
  const item = itemDaAcao(ator, spec.match);
  if (ordem.includes("item") && item) disponiveis.push(`item:${item.type}`);
  if (ordem.includes("spell") && (ator?.itemTypes?.spell ?? []).some((s) => (spec.match?.slugs ?? []).includes(s.slug))) {
    disponiveis.push("spell");
  }
  if (ordem.includes("macro") && res.macroUuid) disponiveis.push("macro");
  return {
    id: spec.id,
    ator: ator?.name ?? "(nenhum)",
    ordem: ordem.join(" → "),
    disponiveis: disponiveis.join(", ") || "NENHUMA",
  };
}
