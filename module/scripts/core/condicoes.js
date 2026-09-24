/**
 * Avaliação das condições `when` do catálogo.
 *
 * Um `when` é uma string, e o prefixo decide como ela é lida. Formas aceitas:
 *
 *   proficiency:medicine:expert   → quem age é Expert OU MELHOR em Medicine
 *   feat:continual-recovery       → quem age TEM esse feat
 *   target-feat:godless-healing   → o ALVO tem esse feat
 *   reaction:shield-block         → marcador de evento (quem dispara resolve)
 *   qualquer outra coisa          → roll option de quem age
 *
 * As formas `feat:` existem porque proficiência e feats não aparecem nas roll
 * options fora de uma rolagem — foi o que fez o Ward Medic não escalar no
 * primeiro teste da FASE 3. E `target-feat:` existe porque Godless Healing é um
 * feat do PACIENTE que encurta a imunidade que ELE recebe: sem olhar os dois
 * lados, essa regra não tem como funcionar.
 */

/** Escada de proficiência, do menor para o maior. */
export const RANKS = ["untrained", "trained", "expert", "master", "legendary"];

/**
 * @param {string} when
 * @param {object} contexto { origem, alvo, adaptador }
 * @returns {boolean}
 */
export function avaliar(when, contexto = {}) {
  if (!when || typeof when !== "string") return false;
  const { origem = null, alvo = null, adaptador = null } = contexto;

  if (when.startsWith("proficiency:")) {
    const [, estatistica, exigido] = when.split(":");
    const atual = adaptador?.getProficiencyRank?.(origem, estatistica) ?? "untrained";
    const i = RANKS.indexOf(atual);
    const j = RANKS.indexOf(exigido);
    return i >= 0 && j >= 0 && i >= j;
  }

  if (when.startsWith("target-feat:")) {
    return adaptador?.hasFeat?.(alvo, when.slice("target-feat:".length)) ?? false;
  }

  if (when.startsWith("feat:")) {
    return adaptador?.hasFeat?.(origem, when.slice("feat:".length)) ?? false;
  }

  // Marcadores de evento não são avaliados aqui: quem dispara a reação decide.
  if (when.startsWith("reaction:")) return false;

  const opcoes = adaptador?.getRollOptions?.(origem) ?? [];
  return opcoes.includes(when);
}

/**
 * Aplica a lista de `overrides` de uma definição, devolvendo a versão efetiva.
 * O último override que casar vence, então a ordem no JSON importa.
 */
export function aplicarOverrides(definicao, contexto) {
  let efetiva = { ...definicao };
  for (const o of definicao.overrides ?? []) {
    if (!avaliar(o.when, contexto)) continue;
    const { when, ...mudancas } = o;
    efetiva = { ...efetiva, ...mudancas, aplicado: [...(efetiva.aplicado ?? []), when] };
  }
  return efetiva;
}
