/**
 * Trovador Assistant — bootstrap.
 *
 * FASE 4: o módulo agora aplica e consulta IMUNIDADES e RECARGAS (pedidos 3 e
 * 4), usando o `EffectTracker` do próprio sistema como motor de expiração, e
 * já tem o PAINEL com os três caminhos de abertura (ficha, HUD do token,
 * controles do Mestre).
 *
 * O que ele faz até aqui: corrige A17 (o Pathfinder 2e não expira efeitos por
 * tempo enquanto há encontro iniciado), diz quem pode ser alvo de quê e por
 * quê, e aplica/remove as imunidades declaradas no catálogo.
 *
 * O que ainda NÃO faz: rolar o teste, aplicar cura e mandar o card ao chat
 * (FASE 5); e suspender as atividades de 10 minutos (FASE 6).
 */

import { MODULE_ID, MODULE_TITLE, log } from "./core/constants.js";
import { registerSettings } from "./core/settings.js";
import { AdapterRegistry } from "./core/AdapterRegistry.js";
import { checkConflicts, checkSocketlib } from "./core/conflicts.js";
import { SocketBridge } from "./core/SocketBridge.js";
import { TimeService } from "./core/TimeService.js";
import { executar as executarDiagnostico, comoTexto } from "./core/Diagnostics.js";
import { resolver as resolverAlvos, resolverNaParty, descrever, STATUS } from "./core/TargetResolver.js";
import { mostrarDiagnostico } from "./apps/DiagnosticsApp.js";
import { ActionCatalog } from "./core/ActionCatalog.js";
import { CooldownRegistry } from "./core/CooldownRegistry.js";
import { abrirPara } from "./apps/AssistPanel.js";
import { abrirPainelGM } from "./apps/GMTokenPanel.js";
import { registrarUsoPelaFicha } from "./apps/QuickUse.js";
import { registrarPerguntaDeSustentar } from "./apps/SustainPrompt.js";
import { registrarEntradas, registrarControles } from "./apps/entrypoints.js";
import { encerrarDia } from "./core/FimDeDia.js";
import { PF2eAdapter } from "./adapters/pf2e/PF2eAdapter.js";
import { auditarIcones } from "./adapters/pf2e/effects.js";
import { Dnd5eAdapter } from "./adapters/dnd5e/Dnd5eAdapter.js";

const registry = new AdapterRegistry();

// O socketlib anuncia-se durante o `init` do Foundry, então a inscrição precisa
// acontecer no escopo do módulo, antes de qualquer hook nosso.
Hooks.once("socketlib.ready", () => SocketBridge.init());

Hooks.once("init", () => {
  log.info("init");
  registerSettings();
  registry.register(PF2eAdapter).register(Dnd5eAdapter);

  // O botão do Mestre no menu à esquerda TEM de ser registrado aqui. O
  // `getSceneControlButtons` dispara na montagem da interface, antes do
  // `ready` — era por isso que o botão nunca aparecia para o Will.
  registrarControles();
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
    targets: {
      resolve: (origemToken, targeting, opcoes) =>
        resolverAlvos(origemToken ?? canvas.tokens?.controlled?.[0], targeting, opcoes),
      /**
       * O caminho da EXPLORAÇÃO, exposto porque não havia como testá-lo: só o
       * painel o alcançava, e o painel só entra nele quando o personagem não
       * tem token na cena — uma condição que nenhuma bateria consegue montar.
       */
      resolveInParty: (origemAtor, membros, targeting, opcoes) =>
        resolverNaParty(origemAtor, membros ?? registry.active?.partyMembers?.(origemAtor) ?? [],
          targeting, { adapter: registry.active, ...(opcoes ?? {}) }),
      describe: descrever,
      STATUS,
    },
    catalog: ActionCatalog,
    cooldowns: CooldownRegistry,
    /** Abre o painel para um token, um TokenDocument, um ator ou o selecionado. */
    open: abrirPara,
    /** Lista de tokens do Mestre (a mesma do botão no menu à esquerda). */
    openGM: abrirPainelGM,
    /** Inicia a rotina de fim de dia (só Mestre); usada pelo botão e pelo calendário. */
    encerrarDia,
    /**
     * Quais vias de resolução existem NESTA instalação, por ação do catálogo.
     * O PF2e já mudou a casa das ações três vezes; em vez de adivinhar, isto
     * pergunta ao próprio sistema.
     */
    probe: (ator = null) => {
      const alvo = ator ?? canvas?.tokens?.controlled?.[0]?.actor ?? game.user?.character ?? null;
      const linhas = ActionCatalog.ativas.map((spec) => registry.active?.probeResolution?.(alvo, spec));
      console.table(linhas);
      return linhas;
    },
    // TODO(FASE 6): pending — PendingQueue
  };
  globalThis.TrovadorAssistant = mod.api;

  if (adapter) adapter.activate();
});

Hooks.once("ready", async () => {
  checkSocketlib();
  checkConflicts();

  // Depois do `ready`: o calendário e o game.pf2e já existem.
  TimeService.init(registry.active);

  // Os dados do catálogo são arquivos, não código (D6) — carregam em runtime.
  await ActionCatalog.carregar();
  await CooldownRegistry.carregar();

  // Confere os ícones declarados ANTES de qualquer efeito ser criado com eles:
  // o Foundry recusa um caminho inexistente com "Invalid Asset" e o efeito
  // nasce sem ícone. O que não existir cai num ícone do núcleo, com aviso.
  await auditarIcones(Object.fromEntries(CooldownRegistry.ids.map((id) => [id, CooldownRegistry.definicao(id)])));

  // Os handlers de socket são registrados em TODO cliente: quem executa é o GM
  // eleito, mas quem chama pode ser qualquer um (R7).
  if (!registry.inert) {
    CooldownRegistry.registrarHandlers(registry.active);
    CooldownRegistry.vigiarFins(registry.active);
    registrarUsoPelaFicha();          // FASE 11: caixa de escolhas ao usar pela ficha
    registrarPerguntaDeSustentar();   // FASE 11: pergunta de Sustentar no início do turno
    registrarEntradas(registry.active);
  }

  // FASE 9: a deixa para outros módulos registrarem catálogo e cooldowns.
  // Quem chega depois do `ready` pode chamar a API direto (`api.ready` = true).
  game.modules.get(MODULE_ID).api.ready = true;
  Hooks.callAll("trovador-assistant.ready", game.modules.get(MODULE_ID).api);

  log.info(`${MODULE_TITLE} ${game.modules.get(MODULE_ID).version} pronto`,
           registry.inert ? "(inerte)" : `(${registry.active.systemId})`);
});
