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

import { log, t, setting, SETTINGS } from "../../core/constants.js";
import { SocketBridge } from "../../core/SocketBridge.js";
import { removerDaOrigem } from "./origem.js";
import { slugDoItem } from "./actions.js";
import { aplicarEfeitoDaAcao } from "./effects.js";
import { aguardarCura, cancelarCura } from "./healing.js";
import { aplicarPorGrau } from "./outcomes.js";
import { coberturaDisponivel, aplicarCobertura } from "./cover.js";
import { montar, fundir } from "./mounted.js";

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
    const achado = (ator.itemTypes?.[tipo] ?? []).find((i) => slugs.includes(slugDoItem(i)));
    if (achado) return achado;
  }
  return null;
}

/**
 * Roda uma via que DEVERIA mandar um card ao chat, e responde `undefined` se
 * nenhum card apareceu.
 *
 * Achado do teste da 0.9.0: o Foundry avisou *"Cannot cast Harm: slot is
 * already expended"* e o módulo respondeu *"Harm resolved (spell)"*. O
 * `cast()` do sistema recusa em silêncio — devolve `undefined` tanto quando
 * conjura quanto quando se recusa — e eu transformava esse `undefined` em
 * `true`. Contar o card de chat é o sinal honesto: sem card, não aconteceu.
 */
async function comCard(fn) {
  const antes = game.messages?.size ?? 0;
  const saida = await fn();
  if (saida === undefined && (game.messages?.size ?? 0) === antes) return undefined;
  return saida ?? true;
}

/**
 * O sistema DISSE NÃO. Diferente de `undefined` ("esta via não existe aqui"):
 * quando a entrada de conjuração recusa (sem espaço, sem Foco, sem uso inato),
 * a cascata PARA. Ver a via `spell`.
 */
export const RECUSADO = Symbol("trovador-assistant.recusado");

/** A magia tem entrada de conjuração capaz de gastar o recurso? */
function entradaDe(magia) {
  const entrada = magia?.spellcasting ?? null;
  return entrada && typeof entrada.cast === "function" ? entrada : null;
}

const VIAS = {
  /** Ação registrada no sistema — o caminho preferido quando existe. */
  "system-action": async (ator, spec, res, alvos) => {
    const acao = acaoDoSistema(res.action ?? spec.match?.slugs?.[0]);
    if (!acao) return undefined;

    // As manobras aceitam UM alvo, e a opção chama-se `target`, no singular.
    // Sem ela o sistema lê `game.user.targets` e **descarta todos menos o
    // primeiro**, em silêncio. E passar o ator cru em vez do token zera o
    // cálculo de distância, então vai o token.
    const alvo = alvos?.[0]?.token ?? canvas?.tokens?.get(alvos?.[0]?.tokenId) ?? null;
    const opcoes = {
      actors: [ator],
      ...(alvo ? { target: alvo } : {}),
      ...(res.options ?? {}),
    };

    // A FORMA LEGADA (`_fn`) — e o erro que ela me custou.
    //
    // Na 1.2.0 eu embrulhei esta via no `comCard`, achando que contar o card no
    // chat seria o sinal honesto. Foi o contrário: o `treatWounds()` do sistema
    // **abre um diálogo** e volta na hora, sem card nenhum. O `comCard` via
    // silêncio e respondia "não resolveu" — e o Tratar Ferimentos, que é a ação
    // mais usada do módulo, parou de resolver na mesa do Will. O log da sessão
    // dele tem três "nenhuma via resolveu treat-wounds" seguidos, cada um com o
    // diálogo aberto logo antes. O diálogo ERA a prova, e eu a ignorei.
    //
    // O sinal honesto para estas é outro e já existia: o OUVINTE DO RESULTADO.
    // A imunidade só nasce quando uma rolagem desta ação chega ao chat, e se o
    // jogador cancelar o diálogo nada nasce. Aqui basta não ter explodido.
    if (acao._fn) {
      await acao.use(opcoes);
      log.debug(`${spec.id}: via legada acionada; quem confirma é o resultado no chat`);
      return true;
    }
    return (await acao.use(opcoes)) ?? true;
  },

  /** O item na ficha: `use()` quando ele sabe se usar, senão o card de chat. */
  item: async (ator, spec) => {
    const item = itemDaAcao(ator, spec.match);
    if (!item) return undefined;
    // Magia com entrada de conjuração NUNCA passa por aqui: o card do item não
    // gasta espaço nenhum. Era o furo do Haste na mesa de 22/10 — a via
    // `spell` foi recusada (ou nem tentada) e esta postou o card de graça.
    if (item.type === "spell" && entradaDe(item)) return undefined;
    usoPeloAssistente.add(ator.id);
    setTimeout(() => usoPeloAssistente.delete(ator.id), 3000);
    return comCard(async () => {
      if (typeof item.use === "function") return item.use();
      if (typeof item.toMessage === "function") return item.toMessage();
      return undefined;
    });
  },

  /**
   * Magia: passa pela entrada de conjuração, para gastar slot e rank certos.
   *
   * A RECUSA É FINAL. O `cast()` do PF2e (8.6.1) chama `consume()`: preparada
   * marca o espaço como gasto, espontânea desconta do rank, inata gasta o uso,
   * de foco gasta o Ponto de Foco — e, se não houver, avisa ("slot expended" /
   * "not enough slots") e NÃO posta card. Antes da 1.6.1 eu tratava essa
   * recusa como "via indisponível" e a cascata seguia para `item`, que postava
   * o card sem gastar nada: o Haste da mesa de 22/10 entrou assim. Agora,
   * sem card, devolve RECUSADO e ninguém tenta outra via.
   *
   * Várias cópias da mesma magia na ficha (duas entradas, ou preparada duas
   * vezes): tenta primeiro a que tem espaço/uso livre.
   */
  spell: async (ator, spec, res) => {
    const slugs = spec.match?.slugs ?? [];
    const magias = (ator.itemTypes?.spell ?? []).filter((s) => slugs.includes(s.slug));
    if (!magias.length) return undefined;
    const comEntrada = magias.filter((m) => entradaDe(m));
    if (!comEntrada.length) {
      // Sem entrada (magia solta na ficha): não há o que gastar; só o card.
      return comCard(async () => magias[0].toMessage?.());
    }
    const magia = comEntrada.find((m) => temRecurso(m)) ?? comEntrada[0];
    const saida = await comCard(async () =>
      entradaDe(magia).cast(magia, { message: true, ...(res.options ?? {}) }));
    if (saida === undefined) {
      log.info(`${spec.id}: o sistema recusou a conjuração de ${magia.name} — nada aplicado`);
      return RECUSADO;
    }
    return saida;
  },

  /**
   * AÇÃO AUXILIAR DE ARMA — o caminho do Aparar.
   *
   * O Aparar não é uma ação do compêndio nem está em `game.pf2e.actions`. Ele é
   * um botão que o sistema pendura em cada ataque cuja arma tem o trait
   * `parry`, do mesmo jeito que Erguer o Escudo e Sacar. E o handler dele já
   * aplica o `Effect: Parry` E tem uma trava contra aparar duas vezes.
   *
   * Por isso o módulo CHAMA o botão do sistema em vez de aplicar o efeito por
   * fora: aplicar por fora seria pular a trava e empilhar dois efeitos. A
   * lição é a mesma do Tratar Ferimentos — quando o sistema já faz, o trabalho
   * do módulo é achar o caminho dele, não refazer.
   */
  auxiliary: async (ator, spec, res) => {
    const nome = res.auxiliary;
    if (!nome) return undefined;
    try {
      for (const ataque of ator.system?.actions ?? []) {
        for (const aux of ataque.auxiliaryActions ?? []) {
          if (aux?.action !== nome) continue;
          await aux.execute();
          log.info(`${spec.id}: ação auxiliar "${nome}" de ${ataque.item?.name ?? "?"} acionada`);
          return true;
        }
      }
    } catch (err) {
      log.error(`ação auxiliar "${nome}" falhou:`, err?.message ?? err);
      return undefined;
    }
    // Nenhum botão: ou a arma não está empunhada, ou o efeito já está ativo —
    // e o sistema esconde o botão nos dois casos.
    log.info(`${spec.id}: nenhuma ação auxiliar "${nome}" disponível agora`);
    return undefined;
  },

  /** Macro de compêndio — como várias ações do PF2e ainda são distribuídas. */
  /**
   * `check` (FASE 9): um teste de perícia contra uma CD do ALVO, rolado pela
   * própria estatística do sistema (R5) — Distracting Sermon é Deception
   * contra a Percepção. A opção `action:<slug>` vai junto para o ouvinte de
   * resultado reconhecer o card e aplicar `outcomes` pelo grau.
   */
  check: async (ator, spec, res, alvos) => {
    const est = ator?.getStatistic?.(res.statistic) ?? ator?.skills?.[res.statistic] ?? null;
    if (!est?.roll) return undefined;
    const alvo = alvos?.[0]?.actor ?? null;
    const cd = alvo && res.dc ? alvo.getStatistic?.(res.dc)?.dc?.value ?? null : null;
    const slug = spec.match?.slugs?.[0] ?? spec.id;
    await est.roll({
      ...(cd != null ? { dc: { value: cd, label: res.dcLabel ?? undefined } } : {}),
      ...(alvo ? { target: alvo } : {}),
      extraRollOptions: [`action:${slug}`, ...(spec.traits ?? []).map((t) => `self:action:trait:${t}`)],
      label: spec.label && !spec.label.includes(".") ? spec.label : undefined,
      traits: spec.traits ?? [],
    });
    return true;
  },

  macro: async (ator, spec, res, alvos) => {
    if (!res.macroUuid) return undefined;
    const macro = await fromUuid(res.macroUuid);
    if (!macro?.execute) return undefined;
    return (await macro.execute({ actor: ator, token: alvos?.[0]?.token ?? null })) ?? true;
  },
};

export const VIAS_CONHECIDAS = Object.keys(VIAS);

/**
 * Palpite barato de "esta cópia ainda pode ser conjurada", só para ESCOLHER
 * entre cópias. Quem decide de verdade é o `consume()` do sistema.
 */
function temRecurso(magia) {
  try {
    const e = entradaDe(magia);
    if (!e) return false;
    if (magia.atWill || magia.isCantrip) return true;
    if (magia.isFocusSpell) return (magia.actor?.system?.resources?.focus?.value ?? 0) > 0;
    if (e.isInnate) return (magia.system?.location?.uses?.value ?? 0) > 0;
    const chave = `slot${magia.rank}`;
    const slot = e.system?.slots?.[chave];
    if (!slot) return true;
    if (e.isPrepared && !e.isFlexible) {
      return (slot.prepared ?? []).some((p) => p?.id === magia.id && !p.expended);
    }
    return (slot.value ?? 0) > 0;
  } catch { return true; }
}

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

  let desistir = null;
  const promessa = new Promise((resolve) => {
    let id = null;
    const encerrar = (valor, motivo) => {
      clearTimeout(relogio);
      if (id !== null) Hooks.off("createChatMessage", id);
      if (motivo) log.debug(`${spec.id}: ouvinte encerrado (${motivo})`);
      resolve(valor);
    };

    const relogio = setTimeout(() => {
      log.warn(`${spec.id}: nenhum resultado em ${Math.round(timeoutMs / 1000)}s — imunidade NÃO aplicada`);
      encerrar(null);
    }, timeoutMs);

    id = Hooks.on("createChatMessage", (msg) => {
      if (!combina(msg)) return;
      log.info(`${spec.id}: resultado no chat — imunidade pode nascer`);
      encerrar(msg);
    });

    desistir = () => encerrar(null, "cancelado");
  });

  // DESISTIR é obrigatório, e a falta dele foi um defeito de verdade.
  //
  // Quando NENHUMA via resolvia, `resolverAcao` devolvia null e ia embora — mas
  // este ouvinte ficava vivo por dois minutos. A próxima rolagem daquela ação,
  // feita à mão pelo jogador, acordava um ouvinte órfão: a cura entrava (porque
  // o bilhete dela também ficara pendurado) e a imunidade NÃO, porque quem a
  // aplica é o painel, que já tinha desistido. É exatamente o que o Will
  // relatou — *"a cura do jogador aplica mas não coloca a imunidade"* — e o log
  // dele mostra três ouvintes órfãos disparando na mesma rolagem.
  promessa.cancelar = () => desistir?.();
  return promessa;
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
/**
 * Atores cujo card de item está sendo postado PELO PRÓPRIO Assistant (via
 * "item"). O gatilho "ao usar pela ficha" (FASE 11) ignora esses cards, senão
 * o Assistant reabriria a própria caixa de escolhas num laço.
 */
export const usoPeloAssistente = new Set();

export async function resolverAcao(ator, spec, alvos = [], opcoes = {}) {
  const res = spec?.resolution ?? {};
  if (res.mode === "manual") return { via: "manual", resultado: null };

  // FASE 11 — a ação já foi usada pela ficha (o card já está no chat): só
  // aplicar o efeito, sem acionar o sistema de novo.
  if (opcoes.semVia) {
    if (alvos.length) marcarAlvos(alvos);
    const efeitos = await aplicarEfeitos(ator, spec, alvos, res);
    return { via: "ficha", resultado: true, aguardando: null, efeitos };
  }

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
  // Duas razões para esperar o card: a imunidade que só nasce com o resultado
  // (Tratar Ferimentos) e, desde a 1.2.0, o GRAU DE SUCESSO das manobras — que
  // é o que decide se cai `assustado 2`, `assustado 1` ou nada.
  const porGrau = !!spec.outcomes && setting(SETTINGS.AUTO_APPLY_OUTCOMES, true);
  const aguardando = (res.cooldownOn === "result" || porGrau)
    ? escutarResultado(ator, spec, { timeoutMs: (res.resultTimeout ?? 120) * 1000 })
    : null;

  // O bilhete da cura, pela mesma razão e com mais pressa: o card de cura do
  // Tratar Ferimentos chega em menos de um segundo depois da perícia, e um
  // bilhete deixado depois da via chegaria tarde demais.
  const bilheteCura = aguardarCura(ator, spec, alvos);

  /** Desarma tudo que foi armado antes da via. Ver o comentário em `escutarResultado`. */
  const desarmar = () => {
    aguardando?.cancelar?.();
    cancelarCura(bilheteCura);
  };

  const ordem = res.via?.length ? res.via : ["system-action", "item", "spell", "macro"];
  for (const via of ordem) {
    const fn = VIAS[via];
    if (!fn) { log.warn(`via "${via}" não existe (ação ${spec.id})`); continue; }
    try {
      const resultado = await fn(ator, spec, res, alvos);
      if (resultado === RECUSADO) {
        desarmar();
        return { via, recusado: true, resultado: null, aguardando: null, efeitos: null };
      }
      if (resultado !== undefined) {
        log.info(`${spec.id} resolvido pela via "${via}"`);
        const efeitos = await aplicarEfeitos(ator, spec, alvos, res);

        // COBERTURA. A ação do sistema aplicaria o `Effect: Cover` sozinha, com
        // um pop-up perguntando o grau — e é por isso que o catálogo passa
        // `options: { effect: false }`. O grau aqui já foi DETECTADO olhando as
        // paredes; perguntar seria pedir ao jogador que repetisse o que o
        // módulo acabou de descobrir.
        // MONTAR de verdade. No teste do Will a ação do catálogo resolveu pela
        // via do sistema — que manda um card e mais nada — e a token do bicho
        // continuou lá. Resolver "Montar" com um alvo escolhido é o pedido
        // explícito de montar naquele alvo; o card sozinho não é resposta.
        if (spec.mountAction && alvos?.[0]?.actor) {
          const r = await montar(ator, alvos[0].actor);
          if (r?.ok) ui.notifications?.info(t("Mounted.Mounted", { nome: alvos[0].actor.name }));
          else if (r?.motivo) ui.notifications?.warn(r.motivo);
        }

        // FUNDIR-SE NO EIDOLON. Mesma ideia do Montar e com os papéis
        // trocados: o alvo escolhido é o eidolon, e quem é escondido é quem
        // clicou. Ver o comentário de `fundir`.
        if (spec.meldAction && alvos?.[0]?.actor) {
          const r = await fundir(ator, alvos[0].actor);
          if (r?.ok) ui.notifications?.info(t("Mounted.Melded", { nome: alvos[0].actor.name }));
          else if (r?.motivo) ui.notifications?.warn(r.motivo);
        }

        if (spec.coverAction) {
          const tk = ator.getActiveTokens?.(true, false)?.[0] ?? null;
          const achado = coberturaDisponivel(tk);
          await aplicarCobertura(ator, achado.grau ?? "standard");
          ui.notifications?.info(t("Cover.Applied", {
            grau: t(`Cover.Level.${achado.grau ?? "standard"}`), motivo: achado.motivo,
          }));
        }

        // O painel também espera por `aguardando` (para a imunidade). Esperar a
        // MESMA promessa em dois lugares é de graça, e deixa a aplicação por
        // grau acontecer assim que o card chega, sem depender de o jogador
        // manter o painel aberto.
        if (aguardando && porGrau) {
          aguardando.then((msg) => {
            if (msg) return aplicarPorGrau(ator, spec, alvos, msg);
          }).catch((err) => log.error(`grau de ${spec.id}:`, err?.message ?? err));
        }

        return { via, resultado, aguardando, efeitos };
      }
    } catch (err) {
      log.error(`via "${via}" falhou em ${spec.id}:`, err?.message ?? err);
      desarmar();
      throw err;
    }
  }
  log.warn(`nenhuma via resolveu ${spec.id} — vias tentadas: ${ordem.join(", ")}`);
  desarmar();
  return null;
}

/**
 * Aplica o efeito da ação em quem foi escolhido.
 *
 * Alcance `self` aplica em quem age — é o caso do Escudo, que não tem "alvo" e
 * mesmo assim precisa do efeito na ficha para o Shield Block existir.
 */
async function aplicarEfeitos(ator, spec, alvos, res) {
  if (!spec.effectUuid || res.applyEffect === false) return null;
  // `effectTo: "origin"` (FASE 9): o alvo é o gatilho, mas quem ganha é quem
  // age — Harvest of Dread escolhe o inimigo amedrontado e dá os PV a você.
  const destinos = (spec.effectTo === "origin" || spec.targeting?.rangeType === "self" || !alvos.length)
    ? [ator]
    : alvos.map((a) => a.actor).filter(Boolean);

  // `effectValueFrom: "target-condition:frightened"` — o número do efeito vem
  // do primeiro alvo. Gravado no contador do efeito (ver aplicarUuid).
  let valor = null;
  if (spec.effectValueFrom?.startsWith("target-condition:") && alvos[0]?.actor) {
    const slug = spec.effectValueFrom.slice("target-condition:".length);
    const c = alvos[0].actor.conditions?.bySlug?.(slug)?.[0];
    valor = c?.value ?? (c ? 1 : 0);
  }

  // `effectExclusive: "per-origin"` — "When you anoint new allies, any
  // previous anointings you made end." Remove os anteriores DESTA origem
  // antes de aplicar, poupando quem continua na lista.
  if (spec.effectExclusive === "per-origin") {
    await SocketBridge.executeAsGM("origem.exclusivo", {
      uuid: spec.effectUuid, origemUuid: ator.uuid, manter: destinos.map((a) => a.uuid),
    });
  }

  // O ITEM viaja junto porque ele carrega o RANK, e o rank decide o número.
  // Sem ele, o Escudo de uma personagem de nível 10 entrava com dureza 5 e o
  // Rousing Splash dava 1d4 — ver `nivelDeConjuracao` em effects.js.
  const item = itemDaAcao(ator, spec.match);
  // `sustain` (FASE 9b): cada efeito leva a marca da INSTÂNCIA, que é o que
  // o botão Sustentar procura depois. Ver core/Sustentar.js.
  let instancia = null;
  if (spec.sustain) {
    const agora = game.time.worldTime;
    const c = game.combat;
    instancia = {
      id: foundry.utils.randomID(), acao: spec.id, variante: spec.varianteAtiva ?? null,
      origem: ator.uuid, inicio: agora,
      teto: spec.sustain.maxSeconds != null ? agora + spec.sustain.maxSeconds : null,
      destino: spec._destino?.id ?? null, papel: "primario",
      // não se sustenta no mesmo turno em que se pronunciou
      inicioTurno: c?.started ? `${c.id}:${c.round}:${c.turn}` : `t:${agora}`,
    };
  }
  const r = await aplicarEfeitoDaAcao(spec, destinos, {
    origem: ator, item, valor, porOrigem: spec.effectPerOrigin === true,
    marcas: instancia ? { instancia } : null,
  });
  r.instancia = instancia;
  log.info(`${spec.id}: efeito aplicado em ${r.aplicados}/${r.total} (${r.pulados} já tinham)` +
           (item?.type === "spell" ? `, rank ${item.rank ?? "?"}` : ""));
  return r;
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


/** Handler do exclusivo por origem (roda no GM eleito). Chamado por `registrarExclusivo`. */
export function registrarExclusivo() {
  SocketBridge.register("origem.exclusivo", async (p) => {
    const origem = p.origemUuid ? await fromUuid(p.origemUuid).catch(() => null) : null;
    const manter = [];
    for (const u of p.manter ?? []) { const a = await fromUuid(u).catch(() => null); if (a) manter.push(a); }
    return removerDaOrigem(p.uuid, origem, { manter });
  });
}
