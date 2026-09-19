/**
 * Detecção de módulos que duplicam o que este faz (decisão D1: autossuficiente).
 * Só avisa uma vez, no `ready`, e só para o GM. Não desliga nada sozinho.
 */

import { log, t } from "./constants.js";

/** id → chave de i18n descrevendo a sobreposição. */
const CONFLICTS = {
  "pf2e-automations": "Conflict.Automations",
  "pf2e-action-support": "Conflict.ActionSupport",
  "pf2e-toolbelt": "Conflict.Toolbelt",
  "xdy-pf2e-workbench": "Conflict.Workbench",
  "times-up": "Conflict.TimesUp",
  "about-time": "Conflict.AboutTime",
};

export function checkConflicts() {
  const found = Object.keys(CONFLICTS).filter((id) => game.modules.get(id)?.active);
  if (!found.length) {
    log.debug("nenhum módulo conflitante detectado");
    return [];
  }
  log.warn("módulos com sobreposição detectados:", found.join(", "));
  if (game.user.isGM) {
    ui.notifications?.warn(t("Conflict.Notice", { modules: found.join(", ") }));
  }
  return found;
}

/** socketlib é opcional, mas sem ele jogadores não conseguem aplicar em aliados. */
export function checkSocketlib() {
  const ok = !!globalThis.socketlib;
  if (!ok) log.warn("socketlib ausente — as mutações ficam restritas a quem tem permissão de update");
  return ok;
}
