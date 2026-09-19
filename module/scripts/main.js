/**
 * Trovador Assistant — bootstrap.
 *
 * FASE 2: o módulo deixa de ser inerte no que diz respeito ao TEMPO. Ele instala
 * um listener de `updateWorldTime` (um só, no GM eleito), registra o socket e
 * passa a corrigir A17 — o Pathfinder 2e não expira efeitos por tempo enquanto
 * há um encontro ativo e iniciado.
 *
 * Ainda NÃO mede alcance (FASE 3) nem aplica efeitos (FASES 4–5).
 */

import { MODULE_ID, MODULE_TITLE, log } from "./core/constants.js";
import { registerSettings } from "./core/settings.js";
import { AdapterRegistry } from "./core/AdapterRegistry.js";
import { checkConflicts, checkSocketlib } from "./core/conflicts.js";
import { SocketBridge } from "./core/SocketBridge.js";
import { TimeService } from "./core/TimeService.js";
import { executar as executarDiagnostico, comoTexto } from "./core/Diagnostics.js";
import { mostrarDiagnostico } from "./apps/DiagnosticsApp.js";
import { PF2eAdapter } from "./adapters/pf2e/PF2eAdapter.js";
import { Dnd5eAdapter } from "./adapters/dnd5e/Dnd5eAdapter.js";

const registry = new AdapterRegistry();

// O socketlib anuncia-se durante o `init` do Foundry, então a inscrição precisa
// acontecer no escopo do módulo, antes de qualquer hook nosso.
Hooks.once("socketlib.ready", () => SocketBridge.init());

Hooks.once("init", () => {
  log.info("init");
  registerSettings();
  registry.register(PF2eAdapter).register(Dnd5eAdapter);
});

Hooks.once("setup", () => {
  const adapter = registry.resolve();
  registry.logState();

  const mod = game.modules.get(MODULE_ID);
  mod.api = {
    get adapter() { return registry.active; },
    get inert() { return registry.inert; },
    version: mod.version,
    time: TimeService,
    socket: SocketBridge,
    diagnose: mostrarDiagnostico,
    diagnoseText: () => comoTexto(executarDiagnostico()),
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

  // Depois do `ready`: o calendário e o game.pf2e já existem.
  TimeService.init(registry.active);

  log.info(`${MODULE_TITLE} ${game.modules.get(MODULE_ID).version} pronto`,
           registry.inert ? "(inerte)" : `(${registry.active.systemId})`);
});
