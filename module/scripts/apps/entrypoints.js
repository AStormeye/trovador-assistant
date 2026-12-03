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
import { encerrarDia } from "../core/FimDeDia.js";

/**
 * A marca do módulo, e por que ela é uma CLASSE e não uma tag `<img>`.
 *
 * O botão da ficha e a ferramenta do menu à esquerda esperam uma classe de
 * ícone — é assim que o Foundry monta `<i class="...">`. E a barra de controles
 * TINGE esse ícone conforme o estado. Uma `<img>` não se deixa tingir; um
 * glifo do Font Awesome sim, e é por isso que estávamos usando um.
 *
 * `.ta-marca` resolve os dois: o SVG entra como MÁSCARA e a cor vem de
 * `currentColor`, então a marca é tingida exatamente como o glifo era. Ver o
 * bloco correspondente na folha de estilo.
 */
const ICONE = "ta-marca";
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

  // O Will, na 1.0.0, com a captura de tela ao lado: *"perceba que o Shapeshift
  // possui o nome, preciso que apareça Assistant também, e a identidade visual
  // do Shapeshift precisa ser usada no Assistant"*. Então o botão passa a ter
  // ícone E nome, exatamente como o outro — `<i>` + `<span>`, sem moldura — e o
  // CSS repete a paleta da logo do Trovador. São dois módulos do mesmo autor;
  // parecerem um só é o certo.
  const nome = t("Assist.Short");
  const dica = t("Assist.Button");
  const a = document.createElement("a");
  a.className = MARCA;
  a.setAttribute("title", dica);
  a.setAttribute("aria-label", dica);
  a.innerHTML = `<i class="${ICONE}"></i> <span>${foundry.utils.escapeHTML(nome)}</span>`;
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
function ligarPainelDeEfeitos(adaptador) {
  if (globalThis.__taMenuDeEfeitos__) return;
  globalThis.__taMenuDeEfeitos__ = true;

  document.addEventListener("contextmenu", async (ev) => {
    const alvo = ev.target?.closest?.("[data-item-id]");
    if (!alvo) return;

    // O pop-up existe para DESEMPATAR entre curandeiros. Com um só não há
    // empate, e abrir uma janela cuja resposta não muda nada é pior do que não
    // abrir: na mesa de 28/10 o Will cancelou e a imunidade sumiu assim mesmo.
    // Um grupo de uma entrada segue o caminho de qualquer efeito — o clique
    // direito apaga, como o Pathfinder faz com todos os outros. Acima de uma, a
    // exclusão é barrada aqui e quem decide é a janela, onde cancelar cancela.
    const dono = atorDoEfeito(alvo.dataset.itemId);
    const efeito = dono?.items?.get(alvo.dataset.itemId);
    const grupo = efeito ? adaptador?.groupOf?.(efeito) : null;
    if (!grupo || (grupo.entradas?.length ?? 0) < 2) return;

    ev.preventDefault();
    ev.stopPropagation();
    ev.stopImmediatePropagation();
    await abrirPorEfeito(efeito, adaptador);
  }, true);
}

/**
 * De quem é este efeito? Procura mais largo do que a versão anterior, que
 * olhava só o token selecionado e o personagem do usuário.
 *
 * O Mestre costuma não ter personagem e não precisa ter token selecionado para
 * ver a ficha de alguém, e era justamente nesse caso que a busca voltava vazia
 * e o clique seguia para o sistema.
 */
function atorDoEfeito(itemId) {
  if (!itemId) return null;
  const perto = [canvas?.tokens?.controlled?.[0]?.actor, game.user?.character].filter(Boolean);
  for (const a of perto) if (a.items?.get(itemId)) return a;
  // Fichas abertas agora, e por último o diretório inteiro.
  for (const janela of foundry.applications?.instances?.values?.() ?? []) {
    const a = janela?.document ?? janela?.actor;
    if (a?.items?.get?.(itemId)) return a;
  }
  return game.actors?.find?.((a) => a.items.get(itemId)) ?? null;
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
  // Este log sai SEMPRE, antes de qualquer decisão. Nas versões 0.9.0 e 1.0.0 o
  // console do Will não trazia nem o sucesso nem o aviso, e foi essa AUSÊNCIA
  // que apontou a causa: a função não estava rodando. Um gancho que não deixa
  // rastro nenhum é um gancho que não dá para diagnosticar à distância.
  log.debug("getSceneControlButtons disparou; GM =", game.user?.isGM === true);
  if (!game.user?.isGM) return;

  const ferramenta = {
    name: "trovador-assistant",
    title: "TROVADOR-ASSISTANT.GM.Control",
    icon: ICONE,
    order: 90,
    button: true,
    visible: true,
    toggle: false,
    onChange: () => abrirPainelGM({ alternar: true }),
    onClick: () => abrirPainelGM({ alternar: true }),
  };

  // Segundo botão, no mesmo grupo: a rotina de fim de dia (só Mestre).
  const ferramentaFim = {
    name: "trovador-encerrar-dia",
    title: "TROVADOR-ASSISTANT.FimDeDia.Control",
    icon: "fa-solid fa-campground",
    order: 91,
    button: true,
    visible: true,
    toggle: false,
    onChange: () => encerrarDia(),
    onClick: () => encerrarDia(),
  };

  // O Foundry mudou a forma de `controls` entre versões (array até a v12,
  // objeto a partir da v13) E os nomes do grupo de tokens. Em vez de apostar
  // num, procuramos por qualquer sinal de "este é o grupo dos tokens" — nome,
  // layer ou chave — e, se nada servir, o primeiro grupo que existir, porque um
  // botão no lugar errado ainda é melhor que botão nenhum.
  const lista = Array.isArray(controls) ? controls : Object.values(controls ?? {});
  const chaves = Array.isArray(controls) ? controls.map((c) => c?.name) : Object.keys(controls ?? {});

  let grupo = Array.isArray(controls)
    ? controls.find((c) => c?.name === "tokens" || c?.name === "token" || c?.layer === "tokens")
    : (controls?.tokens ?? controls?.token ?? null);

  if (!grupo) grupo = lista.find((c) => c?.layer === "tokens") ?? null;

  if (!grupo) {
    grupo = lista[0] ?? null;
    if (grupo) log.warn(`não achei o grupo de tokens; usando "${grupo.name ?? "?"}". Grupos:`, chaves);
  }

  if (!grupo) {
    log.warn("nenhum grupo de controles disponível. Grupos vistos:", chaves);
    log.warn("enquanto isso, o painel do Mestre abre por: TrovadorAssistant.openGM()");
    return;
  }

  const ferramentas = [ferramenta, ferramentaFim];
  if (Array.isArray(grupo.tools)) grupo.tools.push(...ferramentas);
  else if (grupo.tools && typeof grupo.tools === "object") for (const f of ferramentas) grupo.tools[f.name] = f;
  else { log.warn("o grupo de token não tem lista de ferramentas reconhecível"); return; }

  log.info(`painel do Mestre instalado no menu de controles, grupo "${grupo.name ?? "?"}" ` +
           `(ícone de mão, título "${game.i18n.localize(ferramenta.title)}")`);
}

/**
 * O gancho dos controles, registrado CEDO — no `init`, não no `ready`.
 *
 * ISTO É O BUG DO BOTÃO SUMIDO. O Will cobrou três vezes: *"não consigo achar
 * no menu da direita o assistant do mestre"*, *"o botão de assistant do mestre
 * ainda não apareceu"*. O log dele não tinha NEM a linha de sucesso NEM o aviso
 * de "grupo não encontrado" — ou seja, `injetarNosControles` nunca rodou. O
 * `getSceneControlButtons` dispara durante a montagem da interface, que acontece
 * ANTES do `ready`; registrar o ouvinte no `ready` é chegar depois da festa.
 *
 * Duas medidas, porque uma só não basta: registrar no `init` (para os desenhos
 * seguintes) e mandar redesenhar os controles no `ready` (para o desenho que já
 * aconteceu). Redesenhar é barato e idempotente.
 */
export function registrarControles() {
  Hooks.on("getSceneControlButtons", injetarNosControles);
  log.debug("gancho getSceneControlButtons registrado (init)");
}

/** Força o redesenho dos controles, para o botão aparecer já nesta sessão. */
export function redesenharControles() {
  try {
    ui.controls?.render({ force: true });
    log.debug("controles redesenhados");
  } catch (err) {
    log.warn("não consegui redesenhar os controles:", err?.message ?? err);
  }
}

/** Chamado uma vez, no `ready`. */
export function registrarEntradas(adaptador) {
  for (const gancho of ganchosDeFicha()) Hooks.on(gancho, injetarNaFicha);
  Hooks.on("renderTokenHUD", injetarNoHud);

  // UM OUVINTE NO DOCUMENTO, EM CAPTURA — e não um por painel renderizado.
  //
  // A versão anterior se prendia à raiz que o gancho `renderEffectsPanel`
  // entregava. Funcionou até o PF2e 8.6.1, que passou a desenhar o painel num
  // elemento NOVO (`#pf2e-effects-panel`, no meio da tela) e deixou o antigo
  // (`#effects-panel`, na coluna direita) no lugar, vazio. O ouvinte ficou
  // preso ao elemento velho — conferido na mesa de 28/10: o antigo tinha a
  // marca `taLigado`, o vivo não tinha ouvinte nenhum. Nada quebrou, nada
  // apareceu no log; a interceptação só parou de acontecer.
  //
  // No documento e em captura, a escuta chega antes de qualquer ouvinte de
  // qualquer descendente — por regra do DOM, não por ordem de registro. Deixa
  // de importar onde o sistema desenha o painel, e também passa a cobrir a aba
  // de efeitos da ficha e o HUD do token, que nunca estiveram cobertos.
  ligarPainelDeEfeitos(adaptador);

  registrarAtualizacoesGM();
  registrarAtualizacoesDoPainel();
  redesenharControles();
  log.debug("entradas de UI registradas (ficha, HUD, controles, painel de efeitos)");
}
