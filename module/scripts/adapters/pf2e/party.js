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
