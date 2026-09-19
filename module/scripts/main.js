/**
 * Trovador Assistant — bootstrap.
 *
 * FASE 1: o módulo carrega, registra settings, resolve o adaptador e detecta
 * conflitos. Ainda NÃO mede alcance, não aplica efeito e não mexe no tempo.
 */

import { MODULE_ID, MODULE_TITLE, log } from "./core/constants.js";
import { registerSettings } from "./core/settings.js";
import { AdapterRegistry } from "./core/AdapterRegistry.js";
import { checkConflicts, checkSocketlib } from "./core/conflicts.js";
import { PF2eAdapter } from "./adapters/pf2e/PF2eAdapter.js";
import { Dnd5eAdapter } from "./adapters/dnd5e/Dnd5eAdapter.js";

const registry = new AdapterRegistry();

Hooks.once("init", () => {
  log.info("init");
  registerSettings();
  registry.register(PF2eAdapter).register(Dnd5eAdapter);
});

Hooks.once("setup", () => {
  const adapter = registry.resolve();
  registry.logState();

  // API pública do módulo. Cresce a cada fase; por ora só expõe o estado.
  const mod = game.modules.get(MODULE_ID);
  mod.api = {
    get adapter() { return registry.active; },
    get inert() { return registry.inert; },
    version: mod.version,
    // TODO(FASE 2): time  — TimeService
    // TODO(FASE 3): targets — TargetResolver.resolve(originToken, spec)
    // TODO(FASE 4): cooldowns — CooldownRegistry
    // TODO(FASE 5): open(actorOrItem) — abre o AssistDialog
    // TODO(FASE 6): pending — PendingQueue
  };
  globalThis.TrovadorAssistant = mod.api;

  if (adapter) adapter.activate();
});

Hooks.once("ready", () => {
  checkSocketlib();
  checkConflicts();
  log.info(`${MODULE_TITLE} ${game.modules.get(MODULE_ID).version} pronto`,
           registry.inert ? "(inerte)" : `(${registry.active.systemId})`);
});
