/**
 * Os três caminhos até o painel, exatamente como o Will pediu:
 *
 *   1. botão no cabeçalho da FICHA do personagem;
 *   2. botão no HUD do token (ao selecionar);
 *   3. painel do Mestre no menu de controles à esquerda.
 *
 * Por que três e não um: 1 e 2 existem porque *"são ações para o personagem"* —
 * quem age é o jogador, e ele já está ou na ficha ou com o token selecionado.
 * 3 existe porque o Mestre tem dezenas de tokens e caçá-los no mapa é o trabalho
 * que o módulo deveria poupar.
 *
 * NOTA DE COMPATIBILIDADE. A injeção na ficha é feita no DOM, não pelo gancho
 * de "header controls". Motivo: no ApplicationV2 esse gancho é nomeado pela
 * CLASSE da janela (`getCharacterSheetPF2eHeaderControls`), então cobrir as
 * fichas todas exigiria listar as classes do sistema uma a uma e refazer a
 * lista a cada versão do PF2e. Inserir no `.window-header` funciona para
 * qualquer ficha de ator, de qualquer sistema, e é idempotente.
 */

import { MODULE_ID, log, t } from "../core/constants.js";
import { abrirPainel, abrirPara, registrarAtualizacoesDoPainel } from "./AssistPanel.js";
import { abrirPainelGM, registrarAtualizacoesGM } from "./GMTokenPanel.js";
import { abrirPorEfeito } from "./ImmunityDialog.js";

const ICONE = "fa-solid fa-hand-holding-medical";
const MARCA = "trovador-assistant-open";

/**
 * Ganchos de render de ficha.
 *
 * Em vez de uma lista escrita à mão, o nome da classe de ficha é PERGUNTADO ao
 * Foundry — `CONFIG.Actor.sheetClasses`. É como o Trovador Shapeshift faz, e é
 * melhor: cobre ficha de módulo de terceiro e sobrevive a o PF2e renomear uma
 * classe. Os nomes fixos ficam como rede, porque registrar um gancho que nunca
 * dispara não custa nada e deixar de registrar o certo custa o botão.
 */
function ganchosDeFicha() {
  const nomes = new Set(["renderActorSheet", "renderActorSheetV2"]);
  try {
    for (const tipo of Object.keys(CONFIG.Actor?.sheetClasses ?? {})) {
      for (const sc of Object.values(CONFIG.Actor.sheetClasses[tipo] ?? {})) {
        const n = sc?.cls?.name;
        if (n) nomes.add(`render${n}`);
      }
    }
  } catch (err) {
    log.warn("não consegui enumerar as fichas:", err?.message ?? err);
  }
  return [...nomes];
}

function raizDe(app, html) {
  if (app?.element instanceof HTMLElement) return app.element;
  if (html instanceof HTMLElement) return html;
  return html?.[0] ?? null;
}

function tokenDoAtor(ator) {
  return ator?.getActiveTokens?.(true, false)?.[0]
      ?? ator?.getActiveTokens?.()?.[0]
      ?? null;
}

/**
 * Botão no cabeçalho da ficha, AO LADO DO SHAPESHIFT.
 *
 * Pedido do Will na 0.9.0: *"deve ficar ao lado do Shapeshifter e deve ter o
 * mesmo tamanho/hud/cor por causa da identidade visual"*. Os dois módulos são
 * dele; parecerem um só é o certo. Então este botão copia a forma do outro —
 * um `<a>` logo depois do `.window-title`, ícone sozinho, sem moldura — e se
 * posiciona DEPOIS do botão do Shapeshift quando ele existe, para a ordem ser
 * sempre a mesma independentemente de qual módulo desenhou primeiro.
 */
function injetarNaFicha(app, html) {
  const ator = app?.document ?? app?.actor ?? null;
  if (!(ator instanceof Actor)) return;
  if (!ator.isOwner) return;

  const raiz = raizDe(app, html);
  const quadro = raiz?.closest?.(".application") ?? raiz?.closest?.(".app") ?? raiz;
  if (!quadro || app?._minimized) return;

  quadro.querySelectorAll?.(`.${MARCA}`)?.forEach((n) => n.remove());
  const titulo = quadro.querySelector?.(".window-title");
  if (!titulo) return;

  const rotulo = t("Assist.Button");
  const a = document.createElement("a");
  a.className = MARCA;
  a.setAttribute("title", rotulo);
  a.setAttribute("aria-label", rotulo);
  a.innerHTML = `<i class="${ICONE}"></i>`;
  a.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    abrirPara(ator);
  });

  const vizinho = quadro.querySelector(".trovador-shapeshift-open");
  (vizinho ?? titulo).after(a);
}

/**
 * Botão direito no ícone de uma imunidade agrupada → o pop-up que pergunta de
 * qual curandeiro remover. Em captura, para chegar antes do menu do sistema.
 */
function ligarPainelDeEfeitos(raiz, adaptador) {
  if (!raiz || raiz.dataset.taLigado === "1") return;
  raiz.dataset.taLigado = "1";

  raiz.addEventListener("contextmenu", async (ev) => {
    const alvo = ev.target?.closest?.("[data-item-id]");
    if (!alvo) return;

    const candidatos = [canvas?.tokens?.controlled?.[0]?.actor, game.user?.character].filter(Boolean);
    const efeito = candidatos.map((a) => a.items?.get(alvo.dataset.itemId)).find(Boolean);
    if (!efeito || !adaptador?.groupOf?.(efeito)) return;

    ev.preventDefault();
    ev.stopPropagation();
    ev.stopImmediatePropagation();
    await abrirPorEfeito(efeito, adaptador);
  }, true);
}

function injetarNoHud(hud, html) {
  const token = hud?.object ?? null;
  if (!token?.actor || !token.actor.isOwner) return;

  const raiz = html instanceof HTMLElement ? html : html?.[0];
  if (!raiz || raiz.querySelector(".trovador-assistant-hud")) return;

  const coluna = raiz.querySelector(".col.left") ?? raiz.querySelector(".left") ?? raiz;

  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = "control-icon trovador-assistant-hud";
  botao.dataset.tooltip = t("Assist.Button");
  botao.setAttribute("aria-label", t("Assist.Button"));
  botao.innerHTML = `<i class="${ICONE}"></i>`;
  botao.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    abrirPainel(token);
  });
  coluna.appendChild(botao);
}

/**
 * O botão do menu à esquerda. A forma de `controls` mudou entre versões do
 * Foundry (array até a v12, objeto a partir da v13), então as duas são aceitas.
 */
function injetarNosControles(controls) {
  if (!game.user.isGM) return;

  const ferramenta = {
    name: "trovador-assistant",
    title: "TROVADOR-ASSISTANT.GM.Control",
    icon: ICONE,
    order: 90,
    button: true,
    visible: true,
    toggle: false,
    onChange: () => abrirPainelGM(),
    onClick: () => abrirPainelGM(),
  };

  const grupo = Array.isArray(controls)
    ? controls.find((c) => c.name === "token" || c.layer === "tokens")
    : (controls?.tokens ?? controls?.token ?? null);

  if (!grupo) {
    // O Will não achou o botão na 0.9.0. Se o grupo de token mudou de nome,
    // este log diz exatamente o que existe — em vez de eu adivinhar de novo.
    log.warn("não encontrei o grupo de controles de token. Grupos disponíveis:",
      Array.isArray(controls) ? controls.map((c) => c.name) : Object.keys(controls ?? {}));
    log.warn("enquanto isso, o painel do Mestre abre por: TrovadorAssistant.openGM()");
    return;
  }

  if (Array.isArray(grupo.tools)) grupo.tools.push(ferramenta);
  else if (grupo.tools && typeof grupo.tools === "object") grupo.tools[ferramenta.name] = ferramenta;
  else { log.warn("o grupo de token não tem lista de ferramentas reconhecível"); return; }

  log.info(`painel do Mestre instalado no menu de controles, grupo "${grupo.name ?? "?"}" ` +
           `(ícone de mão, título "${game.i18n.localize(ferramenta.title)}")`);
}

/** Chamado uma vez, no `ready`. */
export function registrarEntradas(adaptador) {
  for (const gancho of ganchosDeFicha()) Hooks.on(gancho, injetarNaFicha);
  Hooks.on("renderTokenHUD", injetarNoHud);
  Hooks.on("getSceneControlButtons", injetarNosControles);

  for (const gancho of ["renderEffectsPanel", "renderEffectsPanelPF2e"]) {
    Hooks.on(gancho, (app, html) => ligarPainelDeEfeitos(raizDe(app, html), adaptador));
  }

  registrarAtualizacoesGM();
  registrarAtualizacoesDoPainel();
  log.debug("entradas de UI registradas (ficha, HUD, controles, painel de efeitos)");
}
