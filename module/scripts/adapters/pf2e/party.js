/** Quem existe na mesa, do ponto de vista do Pathfinder 2e. */

import { log } from "../../core/constants.js";

/** Membros da party ativa. `game.actors.party` segue a setting `pf2e.activeParty`. */
export function membros() {
  try { return game.actors.party?.members ?? []; }
  catch { return []; }
}

/**
 * A party a que este ator pertence — a ativa, ou qualquer uma que o contenha.
 *
 * `game.actors.party` é a party ATIVA, e é quase sempre a certa. Mas uma mesa
 * pode ter mais de uma (um grupo B, os NPCs de uma facção), então a busca
 * continua quando a ativa não serve.
 */
export function partyDe(ator) {
  if (!ator) return null;
  try {
    const ativa = game.actors.party ?? null;
    if (ativa?.members?.includes?.(ator)) return ativa;
    for (const p of ator.parties ?? []) if (p) return p;
    return null;
  } catch { return null; }
}

/**
 * O TOKEN DA PARTY na cena atual.
 *
 * Existe por causa do modo de exploração, e este é o pedido do Will depois do
 * teste de jogo:
 *
 *   > *"quando estou usando modo de exploração, o grupo não consegue usar o
 *   > assistant, e isso seria algo importante, permitir que os personagens
 *   > possam ativar o assistant (e considerar os membros da Party todos
 *   > adjacentes) quando a token da party estiver na cena."*
 *
 * Em exploração o Pathfinder troca os tokens individuais por UM token do grupo
 * no mapa regional. Do ponto de vista do módulo, todo mundo some: o painel
 * dizia *"este personagem não tem token na cena"* e acabava ali. Mas a ficção é
 * clara — o grupo está viajando junto, e "adjacente" é a única leitura
 * razoável de quem cabe no mesmo token.
 */
export function tokenDaParty(ator) {
  const party = partyDe(ator);
  if (!party) return null;
  const tk = tokensDe(party)[0] ?? party.getActiveTokens?.()?.[0] ?? null;
  if (tk) log.debug(`token da party "${party.name}" encontrado na cena`);
  return tk ?? null;
}

/** Os membros da party deste ator, sem ele mesmo quando `incluirSelf` é falso. */
export function membrosDaPartyDe(ator, { incluirSelf = true } = {}) {
  const party = partyDe(ator);
  const lista = party?.members ?? [];
  return incluirSelf ? [...lista] : lista.filter((m) => m !== ator);
}

/** Tokens de um ator na cena atual. */
export function tokensDe(ator) {
  try { return ator?.getActiveTokens(true, false) ?? []; }
  catch { return []; }
}

/**
 * O universo de alvos possíveis, antes de qualquer filtro de regra.
 *
 * DEFEITO CORRIGIDO EM 2026-09-24: antes eu só considerava membros da party,
 * mais alvejados e selecionados. No teste da FASE 3 havia três aliados na cena
 * — Arlessa, Azzik e Nyssara, esta última a 5 pés — que simplesmente não
 * apareciam em nenhuma lista. Curar um NPC aliado, um familiar ou um
 * companheiro animal é caso comum demais para exigir alvejar à mão.
 *
 * Agora entram todos os tokens da cena. Os filtros de regra (`allyOnly`,
 * alcance) fazem a triagem depois.
 *
 * CUIDADO COM VAZAMENTO DE INFORMAÇÃO: um token que o jogador não enxerga não
 * pode aparecer na lista dele, senão o módulo entrega a posição de um inimigo
 * escondido. Por isso tokens da cena entram só se estiverem visíveis para quem
 * está olhando — com as exceções de sempre: o Mestre vê tudo, e membros da
 * party, alvos escolhidos e tokens selecionados entram de qualquer forma.
 */
export function universo(origemToken) {
  const vistos = new Set();
  const saida = [];
  const juntar = (token) => {
    if (!token?.id || vistos.has(token.id)) return;
    if (!token.actor) return;
    vistos.add(token.id);
    saida.push(token);
  };

  // Sempre: party, alvejados, selecionados, e quem age.
  for (const m of membros()) for (const t of tokensDe(m)) juntar(t);
  for (const t of game.user?.targets ?? []) juntar(t);
  for (const t of canvas.tokens?.controlled ?? []) juntar(t);
  juntar(origemToken);

  // Demais tokens da cena, respeitando a visibilidade de quem está olhando.
  const ehMestre = game.user?.isGM === true;
  for (const t of canvas.tokens?.placeables ?? []) {
    if (!t.actor) continue;
    if (!ehMestre && t.visible === false) continue;
    juntar(t);
  }

  log.debug(`universo de alvos: ${saida.length} token(s)`);
  return saida;
}

/**
 * Aliado.
 *
 * O campo **Alliance** fica na configuração da ficha, e o Will confirmou as
 * quatro opções da interface: *membro do grupo*, *neutro*, *oposição* e
 * *por ownership* (o padrão, que resolve para grupo quando um jogador é dono).
 * O getter `actor.alliance` já entrega o valor resolvido: `"party"`,
 * `"opposition"` ou `null` para neutro.
 *
 * Consequência para a triagem de alvos, e é deliberada: **neutro não é aliado
 * nem inimigo**. Um NPC neutro não aparece numa ação restrita a aliados, mas
 * também não é tratado como hostil. Se o Will quiser curar um neutro, basta
 * alvejá-lo — alvos escolhidos à mão sempre entram no universo.
 *
 * ARMADILHA DE REGRA: *"You don't count as your own ally"* — uma magia que diz
 * "allies" não inclui quem a lançou, salvo texto explícito ("you and your
 * allies", como em *bless*). Por isso esta função devolve **false** para o
 * próprio ator; quem quiser incluir a origem usa `allowSelf` no ActionSpec.
 */
export function ehAliado(origemAtor, alvoAtor) {
  if (!origemAtor || !alvoAtor) return false;
  if (origemAtor === alvoAtor) return false;
  const a = origemAtor.alliance ?? null;
  const b = alvoAtor.alliance ?? null;
  if (a === null || b === null) return false;
  return a === b;
}

/**
 * Alvo "willing" (Soothe, Lay on Hands, Sound Body…).
 *
 * Não dá para saber de verdade: é decisão do jogador, ou do Mestre para um NPC.
 * A heurística conservadora: quem está na mesma aliança é considerado disposto;
 * quem está na oposição, não. Casos fora disso viram decisão do Mestre, e o
 * módulo apenas avisa em vez de bloquear.
 */
export function ehDisposto(origemAtor, alvoAtor) {
  if (!alvoAtor) return false;
  if (origemAtor === alvoAtor) return true;
  const a = origemAtor?.alliance ?? null;
  const b = alvoAtor.alliance ?? null;
  // Só a oposição é presumida indisposta. Neutro (alliance null) passa: um
  // aldeão ferido aceita cura, e forçar o Mestre a destravar isso seria atrito.
  if (b === "opposition" && a !== "opposition") return false;
  return true;
}

/**
 * Reach para alcance de TOQUE (A11).
 *
 * HISTÓRICO, porque o erro foi meu e vale ficar registrado: no primeiro teste da
 * FASE 3, Sylveth apareceu com reach 10 e eu diagnostiquei um defeito — supus
 * que `getReach({ action: "attack" })` estivesse trazendo o alcance de uma arma.
 * O Will então repetiu o teste com ela **Média** e com ela **Grande**, e os 10
 * pés eram simplesmente o reach de uma criatura Grande. Estava certo o tempo
 * todo. Diagnóstico por leitura de código, sem o dado, erra assim.
 *
 * A troca para `action: "interact"` ficou mesmo assim, por ser a medida
 * semanticamente correta: ela devolve o alcance do CORPO (base, ou `manipulate`
 * quando o ator tem um) e ignora armas. Lançar magia é uma ação manipulate.
 * Para a Sylveth os dois valores coincidem; a diferença só aparece em alguém
 * empunhando uma arma de alcance, que não deve ganhar toque mais longo.
 */
export function reachDesarmado(token) {
  const ator = token?.actor;
  try {
    const r = ator?.getReach?.({ action: "interact" });
    if (Number.isFinite(r)) return r;
  } catch { /* segue para o fallback */ }
  try {
    const attrs = ator?.system?.attributes?.reach;
    const r = attrs?.manipulate ?? attrs?.base;
    if (Number.isFinite(r)) return r;
  } catch { /* segue */ }
  return 5;
}

/**
 * O alcance de uma MANOBRA de combate (Empurrar, Derrubar, Desarmar, Agarrar).
 *
 * Esta é a lacuna do alcance, fechada — e ela estava num lugar que ninguém
 * procuraria: **nos traits das armas**, não nas entradas das ações. Nenhuma das
 * quatro manobras imprime cláusula de alcance. Mas o trait `trip` diz, e os
 * traits `shove`, `disarm` e `grapple` repetem palavra por palavra:
 *
 *   > You can use this weapon to Trip with the Athletics skill even if you
 *   > don't have a free hand. **This uses the weapon's reach (if different from
 *   > your own)** and adds the weapon's item bonus to attack rolls as an item
 *   > bonus to the Athletics check.
 *
 * "If different from your own" só faz sentido se a manobra, sem arma, usasse **o
 * seu próprio alcance**. A regra está dita por implicação, mas está impressa,
 * em quatro lugares, com as mesmas palavras.
 *
 * Consequência prática: tratar as quatro como 5 pés fixos tornaria IMPOSSÍVEL
 * derrubar com uma alabarda a 10 pés, que é jogada comum. E o `ranged-trip`
 * derruba à distância, com −2 — ou seja, Derrubar nem sempre é corpo a corpo.
 *
 * NÃO uso `getReach({action:"attack"})` sem arma de propósito: nessa forma o
 * sistema devolve o `Math.max` do alcance de TODOS os ataques prontos na ficha,
 * então quem tem uma alabarda guardada "derrubaria" a 10 pés desarmado.
 */
export function alcanceDeManobra(token, traits = []) {
  const ator = token?.actor;
  const proprio = reachDesarmado(token);
  if (!ator || !traits.length) return proprio;

  try {
    const armas = (ator.itemTypes?.weapon ?? [])
      .filter((w) => w.isEquipped && traits.some((t) => w.traits?.has?.(t)));
    if (!armas.length) return proprio;

    const alcances = armas.map((w) => {
      try {
        // `ranged-trip` não é alcance de corpo a corpo: é "até o primeiro
        // incremento de alcance da arma".
        if (traits.includes("ranged-trip") && w.traits?.has?.("ranged-trip")) {
          const inc = w.range ?? w.system?.range?.value ?? null;
          if (Number.isFinite(inc) && inc > 0) return inc;
        }
        return ator.getReach({ action: "attack", weapon: w });
      } catch { return null; }
    }).filter((n) => Number.isFinite(n));

    if (!alcances.length) return proprio;
    const melhor = Math.max(proprio, ...alcances);
    if (melhor !== proprio) {
      log.debug(`alcance de manobra: ${melhor} ft pela arma (próprio seria ${proprio})`);
    }
    return melhor;
  } catch (err) {
    log.debug("alcance de manobra falhou, usando o próprio:", err?.message ?? err);
    return proprio;
  }
}
