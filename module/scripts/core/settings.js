/** Registro das settings do módulo. Chamado no hook `init`. */

import { MODULE_ID, SETTINGS, t } from "./constants.js";
import { DiagnosticsMenu } from "../apps/DiagnosticsApp.js";

/** Settings visíveis na janela de configuração, em ordem de exibição. */
const WORLD_SETTINGS = [
  { key: SETTINGS.ENFORCE_RANGE, default: true },
  { key: SETTINGS.ENFORCE_LINE_OF_EFFECT, default: false },
  { key: SETTINGS.PENDING_ACTIVITIES, default: true },
  { key: SETTINGS.COMBAT_INTERRUPTS_PENDING, default: true },
  { key: SETTINGS.ENFORCE_COOLDOWNS, default: true },
  { key: SETTINGS.AUTO_SHIELD_IMMUNITY, default: true },
  { key: SETTINGS.REFRESH_EFFECTS_DURING_COMBAT, default: true },
  { key: SETTINGS.AUTO_APPLY_HEALING, default: true },
  { key: SETTINGS.AUTO_APPLY_OUTCOMES, default: true },
  { key: SETTINGS.AUTO_GRAPPLE_UPKEEP, default: true },
  { key: SETTINGS.AUTO_COVER_UPKEEP, default: true },
  { key: SETTINGS.MOUNTED_PROMPT_DAMAGE, default: true },
  { key: SETTINGS.MOUNTED_PROMPT_SAVES, default: true },
  { key: SETTINGS.MOUNTED_PROMPT_EFFECTS, default: true },
  { key: SETTINGS.AUTO_DISMOUNT, default: true },
  { key: SETTINGS.COMPANIONS_EAT, default: false },
  { key: SETTINGS.OPEN_DAY_NOTES, default: true },
  { key: SETTINGS.ADVANCE_ON_END, default: true },
];

const CLIENT_SETTINGS = [
  { key: SETTINGS.SHOW_INELIGIBLE_TARGETS, default: true },
  { key: SETTINGS.DEBUG_LOG, default: false },
];

export function registerSettings() {
  // Botão do autoteste, no topo da tela de configuração do módulo.
  game.settings.registerMenu(MODULE_ID, "diagnostics", {
    name: t("Diagnostics.Menu.Name"),
    hint: t("Diagnostics.Menu.Hint"),
    label: t("Diagnostics.Menu.Label"),
    icon: "fa-solid fa-stethoscope",
    type: DiagnosticsMenu,
    restricted: false,
  });

  for (const { key, default: def } of WORLD_SETTINGS) {
    game.settings.register(MODULE_ID, key, {
      name: t(`Settings.${key}.Name`),
      hint: t(`Settings.${key}.Hint`),
      scope: "world",
      config: true,
      type: Boolean,
      default: def,
    });
  }

  for (const { key, default: def } of CLIENT_SETTINGS) {
    game.settings.register(MODULE_ID, key, {
      name: t(`Settings.${key}.Name`),
      hint: t(`Settings.${key}.Hint`),
      scope: "client",
      config: true,
      type: Boolean,
      default: def,
    });
  }

  /**
   * O SLUG que liga este módulo ao Trovador Shapeshift.
   *
   * É texto e não interruptor porque é o ÚNICO ponto de contato entre os dois
   * módulos: este aplica um efeito com este slug, o Shapeshift troca arte e
   * tamanho quando o vê. Nenhum dos dois chama o outro. Mudar aqui exige mudar
   * o gatilho lá — e é por isso que o texto de ajuda diz onde.
   */
  game.settings.register(MODULE_ID, SETTINGS.MOUNTED_SLUG, {
    name: t(`Settings.${SETTINGS.MOUNTED_SLUG}.Name`),
    hint: t(`Settings.${SETTINGS.MOUNTED_SLUG}.Hint`),
    scope: "world",
    config: true,
    type: String,
    default: "trovador-montado",
  });

  // Fim de dia: hora da manhã seguinte e descanso exigido (horas).
  game.settings.register(MODULE_ID, SETTINGS.MORNING_HOUR, {
    name: t(`Settings.${SETTINGS.MORNING_HOUR}.Name`),
    hint: t(`Settings.${SETTINGS.MORNING_HOUR}.Hint`),
    scope: "world", config: true, type: String, default: "07:00",
  });
  game.settings.register(MODULE_ID, SETTINGS.REST_HOURS, {
    name: t(`Settings.${SETTINGS.REST_HOURS}.Name`),
    hint: t(`Settings.${SETTINGS.REST_HOURS}.Hint`),
    scope: "world", config: true, type: Number, default: 8,
  });

  // --- estado interno (não aparece na UI) -----------------------------------
  // FASE 6: a fila de atividades pendentes vive aqui, com timestamps ABSOLUTOS.
  game.settings.register(MODULE_ID, SETTINGS.PENDING_QUEUE, {
    scope: "world", config: false, type: Object, default: {},
  });

  // FASE 7: o Will pode desligar entradas do catálogo ou sobrescrever valores.
  game.settings.register(MODULE_ID, SETTINGS.CATALOG_OVERRIDES, {
    scope: "world", config: false, type: Object, default: {},
  });

  // Fim de dia: alimentos extra (nome/slug/trait -> dias que sacia).
  game.settings.register(MODULE_ID, SETTINGS.FOOD_EXTRA, {
    scope: "world", config: false, type: Array, default: [],
  });
}
