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

/**
 * O slug do item, ou o do NOME quando o item não tem um (FASE 9).
 * Item homebrew — o Hieromancer do Eion, importado antes de ganhar slug —
 * chega com `system.slug` vazio, e o Pathfinder não o deriva do nome. Sem
 * esta rede, a ação existe na ficha e o painel diz que não existe.
 */
export function slugDoItem(i) {
  if (!i) return null;
  if (i.slug) return i.slug;
  try { return game.pf2e?.system?.sluggify?.(i.name ?? "") || null; } catch { return null; }
}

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
    if (itens.some((i) => slugs.includes(slugDoItem(i)))) return true;
  }

  // As ações básicas (Tratar Ferimentos entre elas) não ficam na ficha como
  // item: são universais e aparecem pelo compêndio. Quem tem a perícia treinada
  // "tem" a ação, então a ausência do item não é resposta final — por isso
  // `false` aqui significa "não achei item", e o painel não bloqueia nada por
  // causa disso.
  return false;
}

/**
 * Tem esta magia (preparada, espontânea, foco ou inata)?
 * O slug do item basta: a lista de magias do ator já cobre as quatro formas.
 */
export function temMagia(ator, slug) {
  if (!ator || !slug) return false;
  try { return (ator.itemTypes?.spell ?? []).some((s) => slugDoItem(s) === slug); }
  catch { return false; }
}

/**
 * Carrega este item físico?
 *
 * Deliberadamente NÃO exige que esteja empunhado ou vestido. As ferramentas de
 * cura precisam estar na mão pela regra, mas o estado de porte muda a cada
 * troca de mão em combate, e uma ação sumir do painel porque o kit está na
 * mochila seria pior do que aparecer e o jogador saber que tem de sacá-lo.
 * Quem controla a mão é o jogador; o módulo só confere que ele tem o item.
 */
export function temItemFisico(ator, slug) {
  if (!ator || !slug) return false;
  try {
    const inventario = ator.inventory ?? null;
    if (inventario) {
      for (const item of inventario) if (item.slug === slug) return true;
      return false;
    }
    const tipos = ["equipment", "consumable", "weapon", "armor", "shield", "backpack", "treasure"];
    return tipos.some((t) => (ator.itemTypes?.[t] ?? []).some((i) => i.slug === slug));
  } catch { return false; }
}

/** Rede larga: um item com este slug, de qualquer tipo. */
export function temQualquerItem(ator, slug) {
  if (!ator || !slug) return false;
  try { return (ator.items ?? []).some((i) => slugDoItem(i) === slug); }
  catch { return false; }
}
