/** Trovador Assistant — constantes e utilidades de log. */

export const MODULE_ID = "trovador-assistant";
export const MODULE_TITLE = "Trovador Assistant";

/** Namespace usado em actor.flags[...] e em options de updateWorldTime. */
export const FLAG_SCOPE = MODULE_ID;

/** Chaves de settings. Uma constante por chave: nada de string solta no código. */
export const SETTINGS = {
  ENFORCE_RANGE: "enforceRange",
  ENFORCE_LINE_OF_EFFECT: "enforceLineOfEffect",
  PENDING_ACTIVITIES: "pendingActivities",
  COMBAT_INTERRUPTS_PENDING: "combatInterruptsPending",
  AUTO_SHIELD_IMMUNITY: "autoShieldImmunity",
  ENFORCE_COOLDOWNS: "enforceCooldowns",
  REFRESH_EFFECTS_DURING_COMBAT: "refreshEffectsDuringCombat",
  AUTO_APPLY_HEALING: "autoApplyHealing",
  AUTO_APPLY_OUTCOMES: "autoApplyOutcomes",
  AUTO_GRAPPLE_UPKEEP: "autoGrappleUpkeep",
  AUTO_COVER_UPKEEP: "autoCoverUpkeep",
  MOUNTED_PROMPT_DAMAGE: "mountedPromptDamage",
  MOUNTED_PROMPT_SAVES: "mountedPromptSaves",
  MOUNTED_PROMPT_EFFECTS: "mountedPromptEffects",
  AUTO_DISMOUNT: "autoDismount",
  /** Fim de dia: rotina de ceia + descanso. */
  MORNING_HOUR: "morningHour",
  REST_HOURS: "restHours",
  FOOD_EXTRA: "foodExtra",
  COMPANIONS_EAT: "companionsEat",
  OPEN_DAY_NOTES: "openDayNotes",
  ADVANCE_ON_END: "advanceOnEnd",
  /** Texto, não interruptor: o slug que o Shapeshift escuta. */
  MOUNTED_SLUG: "mountedSlug",
  SHOW_INELIGIBLE_TARGETS: "showIneligibleTargets",
  DEBUG_LOG: "debugLog",
  /** Estado interno, não aparece na UI. */
  PENDING_QUEUE: "pendingQueue",
  CATALOG_OVERRIDES: "catalogOverrides",
};

/** Chave do socket deste módulo (module.json traz "socket": true). */
export const SOCKET_NAME = `module.${MODULE_ID}`;

const prefix = `${MODULE_ID} |`;

export const log = {
  info: (...args) => console.log(prefix, ...args),
  warn: (...args) => console.warn(prefix, ...args),
  error: (...args) => console.error(prefix, ...args),
  /** Só sai com a setting debugLog ligada; nunca quebra se a setting não existir. */
  debug: (...args) => {
    try {
      if (game.settings.get(MODULE_ID, SETTINGS.DEBUG_LOG)) console.debug(prefix, ...args);
    } catch { /* settings ainda não registradas */ }
  },
};

/** Atalho de i18n com o prefixo do módulo. */
export const t = (key, data) => {
  const full = `TROVADOR-ASSISTANT.${key}`;
  return data ? game.i18n.format(full, data) : game.i18n.localize(full);
};

/**
 * Traduz uma chave JÁ COMPLETA, como as que o catálogo guarda em `label`
 * ("TROVADOR-ASSISTANT.Action.TreatWounds"). Se a chave não existir, devolve a
 * alternativa — um id cru na tela é feio, mas é melhor que a chave crua.
 */
export const rotulo = (chave, alternativa = "") => {
  if (!chave) return alternativa;
  const texto = game.i18n.localize(chave);
  if (texto !== chave) return texto;
  // Rótulo escrito por extenso no dado ("Haste", "Blessing ◆"), não chave de
  // tradução: vale ele mesmo. Antes caía na alternativa — o id em minúsculas —
  // e o painel mostrava "haste" (achado do Will, 2026-10-23).
  if (!/^[A-Z0-9-]+(\.[A-Za-z0-9_-]+)+$/.test(chave)) return chave;
  return alternativa || chave;
};

/** Lê uma setting sem explodir se ela ainda não foi registrada. */
export const setting = (key, fallback = undefined) => {
  try { return game.settings.get(MODULE_ID, key); } catch { return fallback; }
};
