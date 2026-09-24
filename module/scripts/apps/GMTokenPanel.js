/**
 * Painel do Mestre — a lista de tokens do menu à esquerda.
 *
 * Pedido original do Will: *"para o mestre ter um painel fixo no menu à
 * esquerda ajudaria a evitar o trabalho de vários tokens, ali bastaria o mestre
 * selecionar a token num menu de lista (das que não estão sob ownership de
 * player)"*.
 *
 * O recorte "não está sob ownership de player" é o que dá utilidade à lista: os
 * personagens dos jogadores já têm dono, e o dono abre o painel pela própria
 * ficha. Sobram os NPCs aliados, os familiares, os companheiros e os invocados —
 * justamente os que o Mestre tem de caçar no mapa. O filtro é por PERMISSÃO
 * (algum usuário não-Mestre é OWNER do ator), não por disposição nem por
 * alliance: um NPC aliado controlado pelo Mestre tem de aparecer.
 *
 * ----------------------------------------------------------------------------
 * O QUE MUDOU NA 1.1.0, e por quê. Dois pedidos do Will, que são o mesmo pedido
 * visto de dois ângulos:
 *
 *   *"o assistant do mestre precisa de uma hud diferente que permita ele
 *   'voltar' para a tela com os personagens disponíveis para agir"*
 *
 *   *"os personagens que estiverem em combate devem ser destacados e separados
 *   por uma div, os personagens que estiverem mortos/inconscientes devem ser
 *   colocados em uma div separada também"*
 *
 * VOLTAR. Antes, clicar num token abria MAIS uma janela e deixava a lista
 * aberta atrás; em dez tokens o Mestre terminava com onze janelas na tela. Agora
 * é UMA janela de cada vez: a lista some, o assistente aparece no mesmo lugar e
 * com o mesmo tamanho, e o botão "voltar" desfaz o caminho. A posição é
 * lembrada entre as duas telas de propósito — a janela não deve pular pela tela
 * a cada ida e volta.
 *
 * TRÊS GRUPOS. Um Mestre olha essa lista no meio de um combate, e a pergunta
 * dele nunca é "quem existe nesta cena?", é "quem age agora?". Então quem está
 * na iniciativa vem primeiro, em ordem de iniciativa, destacado; quem caiu vai
 * para o fim, num grupo à parte, porque morto não age mas também não pode sumir
 * (o Mestre precisa dele para o Tratar Ferimentos). O resto fica no meio.
 */

import { MODULE_ID, log, t } from "../core/constants.js";
import { abrirPainel, fecharPainel } from "./AssistPanel.js";

const { ApplicationV2 } = foundry.applications.api;
const esc = (v) => foundry.utils.escapeHTML(String(v ?? ""));

/** Algum usuário não-Mestre é dono deste ator? */
export function souDeJogador(token) {
  const ator = token?.actor;
  if (!ator) return false;
  return game.users.players.some((u) => ator.testUserPermission(u, "OWNER"));
}

/** O combatente deste token no encontro aberto, se houver. */
function combatenteDe(token) {
  const combate = game.combat;
  if (!combate?.started) return null;
  try {
    return combate.combatants.find((c) => (c.token?.id ?? c.tokenId) === token.id) ?? null;
  } catch { return null; }
}

/**
 * Caiu?
 *
 * Quatro perguntas, porque cada mesa marca isso de um jeito: PV zerados, a
 * marca de derrotado do encontro, as condições do Pathfinder e o crânio que o
 * Mestre põe no token à mão. Qualquer uma basta — errar para o lado de listar
 * alguém como caído é barato; errar para o outro lado põe um cadáver na fila
 * de quem age.
 */
export function estaCaido(token) {
  const ator = token?.actor;
  if (!ator) return false;
  try {
    const hp = ator.hitPoints ?? ator.system?.attributes?.hp ?? null;
    if (Number.isFinite(hp?.value) && hp.value <= 0) return true;
    if (combatenteDe(token)?.isDefeated) return true;
    if (ator.hasCondition?.("unconscious", "dying")) return true;
    const derrotado = CONFIG.controlIcons?.defeated ?? "icons/svg/skull.svg";
    if (token.document?.overlayEffect === derrotado) return true;
  } catch (err) {
    log.debug(`não consegui decidir se ${token?.name} caiu:`, err?.message ?? err);
  }
  return false;
}

export class GMTokenPanel extends ApplicationV2 {
  #incluirJogadores = false;

  static DEFAULT_OPTIONS = {
    id: "trovador-gm-panel",
    classes: ["trovador-assistant", "ta-gm"],
    tag: "div",
    window: {
      title: "TROVADOR-ASSISTANT.GM.Title",
      icon: "fa-solid fa-users-gear",
      resizable: true,
      contentClasses: ["ta-gm-conteudo"],
    },
    position: { width: 340, height: 560 },
    actions: {
      abrir: GMTokenPanel.#abrir,
      alternarJogadores: GMTokenPanel.#alternarJogadores,
      atualizar: GMTokenPanel.#atualizar,
      focar: GMTokenPanel.#focar,
    },
  };

  async _prepareContext() {
    const emTurno = game.combat?.started ? (game.combat.combatant?.token?.id ?? null) : null;

    const linhas = (canvas?.tokens?.placeables ?? [])
      .filter((tk) => tk.actor)
      .map((tk) => {
        const combatente = combatenteDe(tk);
        return {
          token: tk,
          dePlayer: souDeJogador(tk),
          combatente,
          iniciativa: combatente?.initiative ?? null,
          agindo: emTurno != null && tk.id === emTurno,
          caido: estaCaido(tk),
          pv: tk.actor.hitPoints ?? tk.actor.system?.attributes?.hp ?? null,
        };
      })
      .filter((l) => this.#incluirJogadores || !l.dePlayer);

    const porNome = (a, b) => a.token.name.localeCompare(b.token.name, game.i18n.lang);
    // Iniciativa alta primeiro, como a barra de combate mostra. Sem iniciativa
    // rolada, o nome desempata em vez de a ordem ficar ao acaso.
    const porIniciativa = (a, b) =>
      (b.iniciativa ?? -Infinity) - (a.iniciativa ?? -Infinity) || porNome(a, b);

    return {
      combate: linhas.filter((l) => l.combatente && !l.caido).sort(porIniciativa),
      prontos: linhas.filter((l) => !l.combatente && !l.caido).sort(porNome),
      caidos: linhas.filter((l) => l.caido).sort(porNome),
      total: linhas.length,
      incluirJogadores: this.#incluirJogadores,
      emCombate: !!game.combat?.started,
    };
  }

  async _renderHTML(ctx) {
    const grupos = [
      this.#grupo("combate", "fa-swords", t("GM.InCombat"), ctx.combate, { ordinal: true }),
      this.#grupo("prontos", "fa-user", t("GM.Available"), ctx.prontos, {}),
      this.#grupo("caidos", "fa-skull", t("GM.Down"), ctx.caidos, { apagado: true }),
    ].filter(Boolean).join("");

    const corpo = ctx.total
      ? grupos
      : `<p class="ta-vazio">${t("GM.Empty")}</p>`;

    return [
      `<p class="ta-motivo">${t("GM.Hint")}</p>`,
      `<div class="ta-gm-grupos">${corpo}</div>`,
      `<footer class="ta-rodape">`,
      `<label class="ta-interruptor"><input type="checkbox" data-action="alternarJogadores"`,
      ctx.incluirJogadores ? " checked" : "", `> ${t("GM.ShowPlayers")}</label>`,
      `<button type="button" class="ta-botao-leve" data-action="atualizar">`,
      `<i class="fa-solid fa-rotate"></i> ${t("Assist.Refresh")}</button>`,
      `</footer>`,
    ].join("");
  }

  /** Uma div por grupo — literalmente o que o Will pediu. Grupo vazio não aparece. */
  #grupo(chave, icone, titulo, linhas, { ordinal = false, apagado = false }) {
    if (!linhas.length) return "";
    const itens = linhas.map((l, i) => this.#linha(l, ordinal ? i + 1 : null)).join("");
    return [
      `<div class="ta-gm-grupo" data-grupo="${esc(chave)}" data-apagado="${apagado}">`,
      `<h3 class="ta-gm-grupo-titulo"><i class="fa-solid ${esc(icone)}"></i> ${esc(titulo)}`,
      `<span class="ta-gm-contador">${linhas.length}</span></h3>`,
      `<ul class="ta-lista-tokens">${itens}</ul>`,
      `</div>`,
    ].join("");
  }

  #linha(l, ordem) {
    const pv = Number.isFinite(l.pv?.value) && Number.isFinite(l.pv?.max)
      ? `<span class="ta-gm-pv" data-zerado="${l.pv.value <= 0}">${l.pv.value}/${l.pv.max}</span>`
      : "";
    const ini = l.iniciativa != null
      ? `<span class="ta-gm-ini" data-tooltip="${t("GM.Initiative")}">${esc(l.iniciativa)}</span>`
      : "";
    const marcaOrdem = ordem != null ? `<span class="ta-gm-ordem">${ordem}</span>` : "";

    return [
      `<li class="ta-token" data-action="abrir" data-token-id="${esc(l.token.id)}"`,
      ` data-de-player="${l.dePlayer}" data-agindo="${l.agindo}" data-caido="${l.caido}">`,
      marcaOrdem,
      `<img src="${esc(l.token.document?.texture?.src ?? l.token.actor?.img ?? "")}" alt="">`,
      `<span class="ta-token-nome">${esc(l.token.name)}</span>`,
      l.agindo ? `<span class="ta-tag ta-tag-turno">${t("GM.Acting")}</span>` : "",
      l.dePlayer ? `<span class="ta-tag">${t("GM.PlayerOwned")}</span>` : "",
      ini, pv,
      `<button type="button" class="ta-botao-leve" data-action="focar" data-token-id="${esc(l.token.id)}"`,
      ` data-tooltip="${t("Assist.Focus")}"><i class="fa-solid fa-crosshairs"></i></button>`,
      `</li>`,
    ].join("");
  }

  _replaceHTML(resultado, conteudo) { conteudo.innerHTML = resultado; }

  /**
   * Abre o assistente NO LUGAR da lista, guardando de onde veio.
   *
   * Fechar antes de abrir é o que faz disto uma navegação e não um empilhamento
   * de janelas — e é o pedido do Will de ter para onde "voltar".
   */
  static async #abrir(_evento, alvo) {
    const token = canvas?.tokens?.get(alvo?.dataset?.tokenId);
    if (!token) return;
    token.control({ releaseOthers: true });

    lembrarPosicao(this);
    await this.close();
    abrirPainel(token, { voltar: abrirPainelGM, posicao: posicaoGuardada() });
  }

  static async #focar(evento, alvo) {
    evento.stopPropagation();
    const token = canvas?.tokens?.get(alvo?.dataset?.tokenId);
    if (!token) return;
    await canvas.animatePan({ x: token.center.x, y: token.center.y, duration: 250 });
    token.control({ releaseOthers: true });
  }

  static async #alternarJogadores() {
    this.#incluirJogadores = !this.#incluirJogadores;
    await this.render();
  }

  static async #atualizar() { await this.render(); }
}

let instancia = null;
let posicao = null;

/** Guarda onde a janela estava, para a ida e a volta caírem no mesmo lugar. */
function lembrarPosicao(app) {
  const p = app?.position;
  if (p) posicao = { left: p.left, top: p.top };
}
function posicaoGuardada() { return posicao ? { ...posicao } : null; }

/**
 * Abre (ou traz de volta) a lista do Mestre.
 *
 * Chamada sem argumento pelo botão do menu, ela ALTERNA — clicar de novo fecha.
 * Chamada como "voltar", ela abre e pronto: fechar o assistente para a lista
 * não aparecer seria o oposto do pedido.
 */
export function abrirPainelGM({ alternar = false } = {}) {
  if (alternar && instancia?.rendered) { lembrarPosicao(instancia); instancia.close(); return null; }

  // Uma janela de cada vez: se o assistente do Mestre está aberto, ele cede o
  // lugar (e a posição) para a lista.
  fecharPainel("gm", { guardarPosicaoEm: (p) => { posicao = p; } });

  instancia ??= new GMTokenPanel();
  const p = posicaoGuardada();
  instancia.render({ force: true, position: p ?? undefined });
  return instancia;
}

/** Mantém a lista viva enquanto a janela está aberta. */
export function registrarAtualizacoesGM() {
  let pendente = null;
  const redesenhar = () => {
    if (!instancia?.rendered) return;
    clearTimeout(pendente);
    pendente = setTimeout(() => { if (instancia?.rendered) instancia.render(); }, 100);
  };
  // Os ganchos de combate entraram na 1.1.0: sem eles os grupos "em combate" e
  // "caídos" mentiriam a cada turno.
  for (const hook of ["createToken", "deleteToken", "updateToken", "canvasReady",
                      "updateActor", "createItem", "deleteItem",
                      "createCombatant", "deleteCombatant", "updateCombat", "deleteCombat"]) {
    Hooks.on(hook, redesenhar);
  }
}
