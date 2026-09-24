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
const MARCA = "ta-entrada";

/** Nomes de gancho de render de ficha que podem existir. Registrar um que nunca
 *  dispara não custa nada; deixar de registrar o certo custa o botão. */
const GANCHOS_FICHA = [
  "renderActorSheet",          // ApplicationV1, se sobrar alguma
  "renderActorSheetV2",        // genérico, quando o core o emite
  "renderCharacterSheetPF2e",
  "renderNPCSheetPF2e",
  "renderFamiliarSheetPF2e",
  "renderCreatureSheetPF2e",
  "renderVehicleSheetPF2e",
];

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

function injetarNaFicha(app, html) {
  const ator = app?.document ?? app?.actor ?? null;
  if (!(ator instanceof Actor)) return;
  if (!ator.isOwner) return;

  const raiz = raizDe(app, html);
  const cabecalho = raiz?.querySelector(".window-header");
  if (!cabecalho || cabecalho.querySelector(`.${MARCA}`)) return;

  // À ESQUERDA, e com o nome ao lado do ícone. Pedido do Will na primeira
  // rodada da 0.4.0: o canto superior direito é do botão de fechar, e um ícone
  // sozinho no meio dos controles não diz o que faz.
  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = `${MARCA} ta-ficha`;
  botao.dataset.tooltip = t("Assist.Button");
  botao.setAttribute("aria-label", t("Assist.Button"));
  botao.innerHTML = `<i class="${ICONE}"></i><span>${t("Assist.Short")}</span>`;
  botao.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    abrirPara(ator);
  });

  cabecalho.prepend(botao);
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
  if (!raiz || raiz.querySelector(`.${MARCA}`)) return;

  const coluna = raiz.querySelector(".col.left") ?? raiz.querySelector(".left") ?? raiz;

  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = `control-icon ${MARCA}`;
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

  if (!grupo) { log.warn("não encontrei o grupo de controles de token; o painel do Mestre fica só na API"); return; }

  if (Array.isArray(grupo.tools)) grupo.tools.push(ferramenta);
  else if (grupo.tools && typeof grupo.tools === "object") grupo.tools[ferramenta.name] = ferramenta;
}

/** Chamado uma vez, no `ready`. */
export function registrarEntradas(adaptador) {
  for (const gancho of GANCHOS_FICHA) Hooks.on(gancho, injetarNaFicha);
  Hooks.on("renderTokenHUD", injetarNoHud);
  Hooks.on("getSceneControlButtons", injetarNosControles);

  for (const gancho of ["renderEffectsPanel", "renderEffectsPanelPF2e"]) {
    Hooks.on(gancho, (app, html) => ligarPainelDeEfeitos(raizDe(app, html), adaptador));
  }

  registrarAtualizacoesGM();
  registrarAtualizacoesDoPainel();
  log.debug("entradas de UI registradas (ficha, HUD, controles, painel de efeitos)");
}
