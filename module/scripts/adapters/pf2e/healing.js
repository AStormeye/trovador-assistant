/**
 * APLICAR A CURA. Pedidos 5 e 6 do Will na 1.0.0:
 *
 *   *"A cura do Treat Wounds não aplica automaticamente por alguma razão."*
 *   *"A cura do heal/harm também não aplica automaticamente."*
 *
 * Por que não aplicava: o Pathfinder 2e rola a cura, manda um card ao chat com
 * um botão de coração e PARA. Quem clica é gente. O módulo resolvia a ação e
 * aplicava a imunidade, mas os pontos de vida ficavam no card esperando um
 * clique — o pior dos dois mundos, porque o paciente saía imune sem ter sido
 * curado. (Na 0.9.0 eu tinha registrado isto como "se a ideia era essa pra ter
 * algum controle, está ok"; na 1.0.0 o Will decidiu que não está. Esta é a
 * decisão dele, e ela vale.)
 *
 * COMO FUNCIONA, e por que assim.
 *
 * O módulo NÃO rola a cura nem recalcula nada (R5) — ele lê o total que o
 * sistema já rolou e manda o próprio sistema aplicar, pelo mesmo caminho que o
 * botão do card usa: `actor.applyDamage()`, com número NEGATIVO para curar.
 * Não existe "applyHealing" no PF2e: cura é dano negativo, e é o sinal que
 * decide. Confirmei isto lendo o código do sistema (actor/base.ts:1082):
 *
 *     const domain = result.finalDamage < 0 ? "healing-received" : "damage-received";
 *
 * Por que NÃO clicar no botão do card: o handler do sistema aplica nos tokens
 * que o USUÁRIO tem selecionados no momento do clique, não nos alvos da ação
 * (chat-message/helpers.ts:90). Num painel que já sabe quem são os alvos, isso
 * seria trocar uma informação certa por uma adivinhação. E `applyDamageFromMessage`
 * não é exportado nem exposto em `game.pf2e` — não há como chamá-lo direito.
 *
 * QUEM É CURADO E QUEM É FERIDO. Heal e Harm são a mesma magia com o sinal
 * trocado conforme o alvo: quem tem void healing é curado por Harm e ferido por
 * Heal. Quem responde isso é o sistema (`actor.isAffectedBy`), nunca uma lista
 * de traits nossa — um dhampir é VIVO e mesmo assim é curado por void. O sinal
 * é responsabilidade de quem chama: `applyDamage` não o inverte sozinho.
 *
 * A JANELA. O card de cura chega depois da resolução, em outro momento — no
 * Tratar Ferimentos, segundos depois da perícia; no Heal, quando o jogador
 * clica em "dano". Então a resolução deixa um BILHETE (quem agiu, em quem, que
 * energia) e este ouvinte espera o card combinar. Fora da janela, ou com origem
 * que não bate, o bilhete não vale: preferir não aplicar a aplicar no alvo
 * errado.
 */

import { log, t, rotulo, setting, SETTINGS } from "../../core/constants.js";
import { SocketBridge } from "../../core/SocketBridge.js";

/** Bilhetes à espera do card de cura. */
const pendentes = [];

/** Mensagens já aplicadas NESTE cliente — trava contra o hook disparar duas vezes. */
const jaAplicadas = new Set();

/** Segundos de espera pelo card, quando a ação não declara outro prazo. */
const JANELA_PADRAO = 60;

/**
 * O total da rolagem é cura ou dano PARA ESTE ALVO?
 *
 * `isAffectedBy(tipo)` responde "este tipo de energia FERE esta criatura?".
 * Vitality fere quem tem void healing; void fere quem não tem. Então o
 * complemento é exatamente a cura.
 */
export function direcaoDaEnergia(ator, tipo) {
  if (!tipo) return "cura";                       // Tratar Ferimentos: cura e ponto

  // O `?.` sozinho não servia aqui, e o teste de mesa jamais pegaria isso: num
  // ator sem `isAffectedBy` a chamada devolve `undefined`, que é falso, que
  // vira "cura" — ou seja, o Harm curaria um vivo, em silêncio. Quando o
  // sistema não sabe responder, o certo é cair no caso COMUM de cada energia,
  // não no caso simpático.
  if (typeof ator?.isAffectedBy !== "function") {
    log.warn(`${ator?.name ?? "ator"} não responde isAffectedBy — usando o caso comum de "${tipo}"`);
    return tipo === "void" ? "dano" : "cura";
  }

  try { return ator.isAffectedBy(tipo) ? "dano" : "cura"; }
  catch (err) {
    log.warn(`isAffectedBy(${tipo}) falhou em ${ator?.name}:`, err?.message ?? err);
    return tipo === "void" ? "dano" : "cura";
  }
}

/** A mensagem traz uma rolagem de CURA? */
function rolagemDeCura(msg) {
  try {
    if (!msg?.isDamageRoll) return null;
    const rolagem = msg.rolls?.[0];
    const kinds = rolagem?.kinds;
    if (!(kinds instanceof Set)) return null;     // não é DamageRoll do sistema
    if (!kinds.has("healing")) return null;       // dano puro: não é conosco
    return rolagem;
  } catch { return null; }
}

/** O slug da origem da mensagem, quando ela declara uma. */
function origemDaMensagem(msg) {
  try {
    const uuid = msg.flags?.pf2e?.origin?.uuid;
    if (!uuid) return null;
    return fromUuidSync(uuid)?.slug ?? null;
  } catch { return null; }
}

function atorDaMensagem(msg) {
  try {
    return msg.actor ?? ChatMessage.getSpeakerActor?.(msg.speaker ?? {}) ?? null;
  } catch { return null; }
}

/**
 * Deixa o bilhete. Chamado pela resolução, ANTES de acionar o sistema — o card
 * do Tratar Ferimentos chega em menos de um segundo e um bilhete deixado depois
 * chegaria tarde.
 */
/**
 * Esta ação pode produzir cura?
 *
 * O bilhete só é deixado para quem cura, e não para toda resolução, por um
 * motivo concreto: o card de cura do Tratar Ferimentos não declara origem, e um
 * bilhete aberto do Escudo o engoliria e aplicaria os PV nos alvos errados. O
 * catálogo declara: `targeting.healingType` (quando a energia decide o sinal)
 * ou `heals: true` (quando a ação cura e ponto).
 */
export function podeCurar(spec) {
  return spec?.heals === true || !!spec?.targeting?.healingType;
}

export function aguardarCura(ator, spec, alvos) {
  if (!setting(SETTINGS.AUTO_APPLY_HEALING, true)) return null;
  if (!ator || !podeCurar(spec)) return null;

  const destinos = (alvos ?? [])
    .map((a) => ({
      actorUuid: a.actor?.uuid ?? null,
      tokenUuid: canvas?.tokens?.get(a.tokenId)?.document?.uuid ?? null,
      nome: a.name ?? a.actor?.name ?? "?",
    }))
    .filter((d) => d.actorUuid);

  // Alcance `self` não tem alvo escolhido: quem age é quem recebe.
  if (!destinos.length) {
    const tk = ator.getActiveTokens?.(true, true)?.[0] ?? null;
    destinos.push({ actorUuid: ator.uuid, tokenUuid: tk?.uuid ?? null, nome: ator.name });
  }

  const segundos = spec?.resolution?.healingWindow ?? JANELA_PADRAO;
  const bilhete = {
    atorId: ator.id,
    specId: spec?.id ?? "?",
    rotuloAcao: rotulo(spec?.label, spec?.id ?? "?"),
    slugs: new Set([...(spec?.match?.slugs ?? []), spec?.resolution?.action].filter(Boolean)),
    tipo: spec?.targeting?.healingType ?? null,
    destinos,
    expira: Date.now() + segundos * 1000,
  };
  pendentes.push(bilhete);
  log.debug(`bilhete de cura para ${bilhete.specId}: ${destinos.length} alvo(s), ${segundos}s de janela`);
  return bilhete;
}

/**
 * Rasga um bilhete.
 *
 * Chamado quando a resolução DESISTE — nenhuma via respondeu, ou uma delas
 * explodiu. Sem isto o bilhete ficava vivo por um minuto e era resgatado pela
 * próxima rolagem daquela ação feita à mão: a cura entrava sem que o painel
 * soubesse, e portanto sem imunidade. Foi o que o Will viu em mesa.
 */
export function cancelarCura(bilhete) {
  if (!bilhete) return false;
  const i = pendentes.indexOf(bilhete);
  if (i < 0) return false;
  pendentes.splice(i, 1);
  log.debug(`bilhete de cura de ${bilhete.specId} cancelado`);
  return true;
}

/** Tira do caminho os bilhetes vencidos. */
function limparVencidos() {
  const agora = Date.now();
  for (let i = pendentes.length - 1; i >= 0; i--) {
    if (pendentes[i].expira <= agora) {
      log.debug(`bilhete de cura de ${pendentes[i].specId} venceu sem card`);
      pendentes.splice(i, 1);
    }
  }
}

/**
 * O bilhete que combina com esta mensagem.
 *
 * A origem manda quando existe: se o card diz que veio do `heal`, ele não serve
 * para um bilhete de Medicina de Batalha aberto no mesmo minuto. Quando o card
 * não declara origem — é o caso da cura que o fluxo do Tratar Ferimentos rola —
 * o ator e a janela decidem.
 */
function bilheteDe(msg) {
  limparVencidos();
  const ator = atorDaMensagem(msg);
  if (!ator) return null;
  const slug = origemDaMensagem(msg);

  for (let i = 0; i < pendentes.length; i++) {
    const b = pendentes[i];
    if (b.atorId !== ator.id) continue;
    if (slug && b.slugs.size && !b.slugs.has(slug)) continue;
    return { bilhete: b, indice: i, ator };
  }
  return null;
}

/**
 * O ouvinte. Um por cliente, mas quem EXECUTA é o GM eleito (via socket): um
 * jogador não tem permissão de escrita nos pontos de vida do aliado.
 */
export function registrarCuraAutomatica() {
  Hooks.on("createChatMessage", async (msg) => {
    try {
      if (jaAplicadas.has(msg.id)) return;
      const rolagem = rolagemDeCura(msg);
      if (!rolagem) return;

      const achado = bilheteDe(msg);
      if (!achado) return;

      // Um card, um bilhete: consumir agora impede que dois cards seguidos
      // (o do anúncio e o do resultado) apliquem a mesma cura duas vezes.
      pendentes.splice(achado.indice, 1);
      jaAplicadas.add(msg.id);

      await aplicarDaMensagem(msg, rolagem, achado.bilhete);
    } catch (err) {
      log.error("cura automática falhou:", err?.message ?? err);
    }
  });

  SocketBridge.register("cura.aplicar", executarNoGM);
  log.debug("cura automática armada");
}

/** Monta o pedido e manda para o GM eleito. */
async function aplicarDaMensagem(msg, rolagem, bilhete) {
  const total = Math.abs(Math.trunc(rolagem.total ?? 0));
  if (!total) {
    log.debug(`${bilhete.specId}: rolagem de cura com total 0 — nada a aplicar`);
    return;
  }

  const alvos = [];
  for (const d of bilhete.destinos) {
    const ator = await fromUuid(d.actorUuid).catch(() => null);
    if (!ator) { log.warn(`alvo ${d.nome} sumiu antes da cura`); continue; }
    alvos.push({ ...d, direcao: direcaoDaEnergia(ator, bilhete.tipo) });
  }
  if (!alvos.length) return;

  const resultado = await SocketBridge.executeAsGM("cura.aplicar", {
    mensagemId: msg.id,
    total,
    alvos: alvos.map(({ actorUuid, tokenUuid, nome, direcao }) => ({ actorUuid, tokenUuid, nome, direcao })),
    itemUuid: msg.flags?.pf2e?.origin?.uuid ?? null,
    opcoes: msg.flags?.pf2e?.context?.options ?? [],
    outcome: msg.flags?.pf2e?.context?.outcome ?? null,
  });

  const curados = alvos.filter((a) => a.direcao === "cura").map((a) => a.nome);
  const feridos = alvos.filter((a) => a.direcao === "dano").map((a) => a.nome);

  if (curados.length) {
    ui.notifications?.info(t("Healing.Applied", {
      acao: bilhete.rotuloAcao, n: total, nomes: curados.join(", "),
    }));
  }
  // O aviso do dano é separado e explícito: com Heal de 3 ações numa emanação
  // que pega um morto-vivo, o mesmo card cura uns e fere outros, e ninguém deve
  // descobrir isso pela barra de vida.
  if (feridos.length) {
    ui.notifications?.warn(t("Healing.Damaged", {
      acao: bilhete.rotuloAcao, n: total, nomes: feridos.join(", "),
    }));
  }
  log.info(`${bilhete.specId}: ${total} PV — curou [${curados.join(", ") || "—"}], ` +
           `feriu [${feridos.join(", ") || "—"}]`);
  return resultado;
}

/**
 * A escrita, no GM eleito.
 *
 * Espelha o que o botão do card faz (chat-message/helpers.ts:144):
 *
 *   - CURA: número negativo, `skipIWR: true`. IWR não se aplica a cura, e
 *     deixar `final` desligado preserva os modificadores de `healing-received`
 *     (Pilão do Curandeiro, por exemplo) que o sistema soma sozinho.
 *   - DANO: a ROLAGEM inteira, não o total. Detalhe que só se vê lendo o
 *     sistema: `applyDamage` só roda o IWR quando recebe um `DamageRoll`; com
 *     um número cru ele pula o IWR em silêncio (actor/base.ts:1073-1080), o que
 *     daria dano cheio a quem resiste. Como a rolagem não atravessa o socket, o
 *     GM a reencontra pela mensagem, que existe em todos os clientes.
 */
async function executarNoGM(p) {
  const item = p.itemUuid ? await fromUuid(p.itemUuid).catch(() => null) : null;
  const opcoes = new Set(p.opcoes ?? []);
  const rolagem = game.messages?.get(p.mensagemId)?.rolls?.[0] ?? null;
  const feitos = [];

  for (const alvo of p.alvos ?? []) {
    try {
      const ator = await fromUuid(alvo.actorUuid);
      if (!ator) continue;
      const tokenDoc = (alvo.tokenUuid ? await fromUuid(alvo.tokenUuid).catch(() => null) : null)
        ?? ator.getActiveTokens?.(true, true)?.[0]
        ?? null;
      if (!tokenDoc) { log.warn(`${alvo.nome} não tem token na cena — cura não aplicada`); continue; }

      if (alvo.direcao === "cura") {
        await ator.applyDamage({
          damage: -p.total,
          token: tokenDoc,
          item: item ?? null,
          skipIWR: true,
          rollOptions: opcoes,
          outcome: p.outcome ?? null,
        });
      } else {
        await ator.applyDamage({
          damage: rolagem ?? p.total,
          token: tokenDoc,
          item: item ?? null,
          rollOptions: opcoes,
          outcome: p.outcome ?? null,
        });
      }
      feitos.push(alvo.nome);
    } catch (err) {
      log.error(`aplicar cura em ${alvo.nome}:`, err?.message ?? err);
    }
  }
  return feitos;
}

/** Só para o arquivo de testes: quantos bilhetes estão abertos agora. */
export function bilhetesAbertos() { limparVencidos(); return pendentes.length; }
