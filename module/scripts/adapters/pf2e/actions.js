/**
 * "Este personagem tem esta ação na ficha?"
 *
 * Versão mínima e deliberada. O casamento COMPLETO entre o item que o jogador
 * clicou e a entrada do catálogo — com variantes, traits e itens homônimos — é
 * `matchAction`, da FASE 5. Aqui só se responde à pergunta que o painel precisa
 * para pintar a etiqueta "na ficha": existe um item dos tipos declarados cujo
 * slug está na lista do `match`?
 *
 * Continua sendo DADO e não código (R4): a decisão inteira vem do bloco `match`
 * do ActionSpec. O que é específico do Pathfinder — e por isso mora aqui, e não
 * no núcleo (R3) — é `item.slug` e `actor.itemTypes`.
 */

/**
 * @param {Actor} ator
 * @param {object} spec ActionSpec (usa só `spec.match`)
 * @returns {boolean|null} null quando não dá para decidir (sem ator, ou o spec
 *   não declara `match` — e aí a etiqueta simplesmente não aparece, em vez de
 *   mentir "não está na ficha").
 */
export function possuiAcao(ator, spec) {
  const match = spec?.match;
  if (!ator || !match) return null;
  if (match.system && match.system !== game.system.id) return false;

  // Ação BÁSICA (Tratar Ferimentos é uma): todo mundo tem, ela não vive como
  // item na ficha. Etiquetar "sem item" aí era mentira — e foi a primeira
  // queixa do Will na 0.5.0. Sem etiqueta é a resposta honesta.
  if (match.basic) return null;

  const slugs = match.slugs ?? [];
  if (!slugs.length) return null;

  const tipos = match.itemTypes?.length ? match.itemTypes : ["action", "feat", "spell"];
  for (const tipo of tipos) {
    const itens = ator.itemTypes?.[tipo] ?? [];
    if (itens.some((i) => slugs.includes(i.slug))) return true;
  }

  // As ações básicas (Tratar Ferimentos entre elas) não ficam na ficha como
  // item: são universais e aparecem pelo compêndio. Quem tem a perícia treinada
  // "tem" a ação, então a ausência do item não é resposta final — por isso
  // `false` aqui significa "não achei item", e o painel não bloqueia nada por
  // causa disso.
  return false;
}
