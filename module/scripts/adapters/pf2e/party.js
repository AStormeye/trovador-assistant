/** Quem existe na mesa, do ponto de vista do Pathfinder 2e. */

import { log } from "../../core/constants.js";

/** Membros da party ativa. `game.actors.party` segue a setting `pf2e.activeParty`. */
export function membros() {
  try { return game.actors.party?.members ?? []; }
  catch { return []; }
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
 * Aliado. No PF2e a `alliance` vale "party" | "opposition" | null.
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
  if (b === "opposition" && a !== "opposition") return false;
  return true;
}

/**
 * Reach para alcance de TOQUE (A11).
 *
 * DEFEITO CORRIGIDO EM 2026-09-24: eu usava `getReach({ action: "attack" })`,
 * que devolve o maior alcance entre os ataques do ator — então quem empunha uma
 * arma de alcance recebia 10 pés de "toque". No teste da FASE 3, Sylveth apareceu
 * com reach 10 e magias de toque ganharam o dobro do alcance.
 *
 * O certo é `action: "interact"`, que devolve o alcance do corpo (base, ou
 * `manipulate` quando o ator tem um), ignorando armas. Lançar magia é uma ação
 * manipulate, então é essa a medida coerente com a regra.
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
