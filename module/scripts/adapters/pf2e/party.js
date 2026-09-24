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
 * Party primeiro, porque é o caso do pedido 1 ("membros da Party que podem ser
 * alvo"), mais o que o jogador alvejou ou selecionou à mão — senão o módulo
 * ficaria inútil para curar um NPC aliado ou um familiar.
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

  for (const m of membros()) for (const t of tokensDe(m)) juntar(t);
  for (const t of game.user?.targets ?? []) juntar(t);
  for (const t of canvas.tokens?.controlled ?? []) juntar(t);
  juntar(origemToken);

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

/** Reach desarmado — é o alcance real de uma magia de toque (A11). */
export function reachDesarmado(token) {
  try {
    const r = token?.actor?.getReach?.({ action: "attack" });
    return Number.isFinite(r) ? r : 5;
  } catch { return 5; }
}
