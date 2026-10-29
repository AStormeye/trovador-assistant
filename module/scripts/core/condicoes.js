/**
 * Avaliação das condições `when` do catálogo.
 *
 * Um `when` é uma string, e o prefixo decide como ela é lida. Formas aceitas:
 *
 *   proficiency:medicine:expert   → quem age é Expert OU MELHOR em Medicine
 *   feat:continual-recovery       → quem age TEM esse feat
 *   target-feat:godless-healing   → o ALVO tem esse feat
 *   spell:shield                  → quem age tem essa magia preparada/conhecida
 *   item:healers-toolkit          → quem age carrega esse item
 *   has:qualquer-coisa            → quem age tem um item com esse slug, de
 *                                   qualquer tipo (rede larga, para casos raros)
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

  /**
   * `!qualquer-forma` — a negação. Nasceu do Anoint: "a creature that is
   * already sanctified can't be anointed" é `!target-trait:holy`. Sem ela, cada
   * regra negativa pediria uma forma nova de `when`.
   */
  if (when.startsWith("!")) return !avaliar(when.slice(1), contexto);

  /**
   * As formas `target-…` da FASE 9. Todas olham o ALVO, e as que dizem
   * "origin" comparam com QUEM AGE — é o que torna possível "Anointed by YOU".
   *
   *   target-is-origin                 → o alvo é quem age
   *   target-effect-from-origin:<slug> → o alvo tem esse efeito, vivo, posto por quem age
   *   target-same-deity                → alvo e origem têm a mesma deidade
   *   target-trait:<trait>             → o alvo tem esse trait
   *   target-condition:<slug>          → o alvo está sob essa condição
   */
  if (when === "target-is-origin") {
    return !!alvo && !!origem && (alvo === origem || alvo.uuid === origem.uuid);
  }
  if (when.startsWith("target-effect-from-origin:")) {
    return adaptador?.hasEffectFromOrigin?.(alvo, when.slice("target-effect-from-origin:".length), origem) ?? false;
  }
  if (when === "target-same-deity") {
    return adaptador?.sameDeity?.(alvo, origem) ?? false;
  }
  if (when.startsWith("target-trait:")) {
    return adaptador?.hasTrait?.(alvo, when.slice("target-trait:".length)) ?? false;
  }
  if (when.startsWith("target-condition:")) {
    return (adaptador?.conditionValue?.(alvo, when.slice("target-condition:".length)) ?? 0) > 0;
  }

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

  if (when.startsWith("spell:")) {
    return adaptador?.hasSpell?.(origem, when.slice("spell:".length)) ?? false;
  }

  if (when.startsWith("item:")) {
    return adaptador?.hasPhysical?.(origem, when.slice("item:".length)) ?? false;
  }

  if (when.startsWith("has:")) {
    return adaptador?.hasAnyItem?.(origem, when.slice("has:".length)) ?? false;
  }

  /**
   * `weapon-trait:parry` — o personagem empunha uma arma com este trait?
   *
   * Existe pelo Aparar, e a regra dele mora num lugar improvável: não há ação
   * de Aparar no compêndio nem no registro do sistema. O que existe é o TRAIT
   * da arma, que diz *"While wielding this weapon, if your proficiency with it
   * is trained or better, you can spend a single action..."*. Então a pergunta
   * certa não é "você tem a ação?", é "você está com a arma na mão?".
   */
  if (when.startsWith("weapon-trait:")) {
    return adaptador?.hasEquippedWeaponWithTrait?.(origem, when.slice("weapon-trait:".length)) ?? false;
  }

  /**
   * `cover-available` — há cobertura a tomar daqui?
   *
   * Pedido do Will, textual: *"Get Cover (apenas se o personagem estiver
   * adjacente a uma parede ou algo que permita a ele fazer isso)"*. É a única
   * condição do catálogo que olha o MAPA em vez da ficha. Ver adapters/pf2e/cover.js.
   */
  if (when === "cover-available") {
    return adaptador?.coverAvailable?.(origem)?.pode === true;
  }

  /**
   * `free-hand` — o requisito impresso das cinco manobras.
   *
   * Grapple, Shove, Trip, Disarm e Reposition dizem, todas, *"You have at least
   * one hand free"*. O módulo não conferia isso, e a mesa de 28/09 mostrou o
   * preço: a Rih'la estava com ZERO mãos livres e o painel oferecia as cinco.
   */
  if (when === "free-hand") {
    return (adaptador?.freeHands?.(origem) ?? 1) >= 1;
  }

  /**
   * `maneuver-weapon:trip` — a exceção que o Will levantou, e que é impressa.
   *
   * Os traços Disarm, Shove, Trip, Grapple e Ranged Trip dizem, cada um, a
   * mesma coisa: *"You can use this weapon to <Manobra> with the Athletics
   * skill EVEN IF YOU DON'T HAVE A FREE HAND"*. A arma faz o papel da mão. Sem
   * isto, quem empunha um chicote ficaria proibido de Desarmar — que é
   * exatamente a coisa para a qual aquela arma existe.
   *
   * O alcance dessa exceção já valia desde a 1.2.0 (`alcanceDeManobra` lê o
   * mesmo traço, e trata `ranged-trip` como incremento de alcance, não reach);
   * o que faltava era a metade da mão.
   *
   * Deliberadamente NÃO é `weapon-trait:` — ver `hasManeuverWeapon`.
   */
  if (when.startsWith("maneuver-weapon:")) {
    return adaptador?.hasManeuverWeapon?.(origem, when.slice("maneuver-weapon:".length)) ?? false;
  }

  /**
   * `holding-grapple` — a alternativa impressa do Reposicionar.
   *
   * *"You either have at least one hand free, OR you're grabbing or restraining
   * the target"*. Sem esta metade, quem já segura a criatura seria impedido de
   * reposicioná-la, que é o caso mais comum da ação.
   */
  if (when === "holding-grapple") {
    return (adaptador?.heldGrapples?.(origem) ?? []).length > 0;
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

/**
 * Os requisitos de uma ação foram atendidos?
 *
 * Pedido do Will: *"as opções que aparecem no assistant devem ser apenas as que
 * o personagem pode realizar"*. Não deve aparecer Escudo para quem não tem o
 * cantrip, nem Medicina de Batalha para quem não tem o feat — e o Tratar
 * Ferimentos depende de ser treinado em Medicine E de ter ferramentas de cura,
 * que foi o ponto que ele levantou sobre o Healer's Toolkit.
 *
 * Cada requisito é `{when}` (um só), `{anyOf}` (basta um — é o caso das
 * ferramentas, que têm substitutos) ou `{allOf}` (todos). O `label` é a chave
 * de i18n que explica o que falta, porque uma ação sumir sem explicação é pior
 * do que aparecer bloqueada.
 *
 * @returns {{ok: boolean, faltando: object[]}}
 */
export function atende(requisitos, contexto = {}) {
  const lista = Array.isArray(requisitos) ? requisitos : [];
  const faltando = [];
  for (const r of lista) {
    const ok = Array.isArray(r.anyOf) ? r.anyOf.some((w) => avaliar(w, contexto))
             : Array.isArray(r.allOf) ? r.allOf.every((w) => avaliar(w, contexto))
             : avaliar(r.when, contexto);
    if (!ok) faltando.push(r);
  }
  return { ok: faltando.length === 0, faltando };
}
