/**
 * Painel do Mestre — a lista de tokens do menu à esquerda.
 *
 * Pedido do Will, textual: *"para o mestre ter um painel fixo no menu à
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
 * Existe o interruptor "incluir tokens de jogador" porque em mesa o Mestre
 * acaba resolvendo pelo jogador ausente, e nesse momento a lista curta atrapalha.
 */

import { MODULE_ID, t } from "../core/constants.js";
import { abrirPainel } from "./AssistPanel.js";

const { ApplicationV2 } = foundry.applications.api;
const esc = (v) => foundry.utils.escapeHTML(String(v ?? ""));

/** Algum usuário não-Mestre é dono deste ator? */
export function souDeJogador(token) {
  const ator = token?.actor;
  if (!ator) return false;
  return game.users.players.some((u) => ator.testUserPermission(u, "OWNER"));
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
    },
    position: { width: 320, height: 520 },
    actions: {
      abrir: GMTokenPanel.#abrir,
      alternarJogadores: GMTokenPanel.#alternarJogadores,
      atualizar: GMTokenPanel.#atualizar,
    },
  };

  async _prepareContext() {
    const tokens = (canvas?.tokens?.placeables ?? [])
      .filter((tk) => tk.actor)
      .map((tk) => ({ token: tk, dePlayer: souDeJogador(tk) }))
      .filter((l) => this.#incluirJogadores || !l.dePlayer)
      .sort((a, b) => a.token.name.localeCompare(b.token.name, game.i18n.lang));
    return { linhas: tokens, incluirJogadores: this.#incluirJogadores };
  }

  async _renderHTML(ctx) {
    const linhas = ctx.linhas.map((l) => [
      `<li class="ta-token" data-action="abrir" data-token-id="${esc(l.token.id)}"`,
      ` data-de-player="${l.dePlayer}">`,
      `<img src="${esc(l.token.document?.texture?.src ?? l.token.actor?.img ?? "")}" alt="">`,
      `<span class="ta-token-nome">${esc(l.token.name)}</span>`,
      l.dePlayer ? `<span class="ta-tag">${t("GM.PlayerOwned")}</span>` : "",
      `</li>`,
    ].join(""));

    const lista = linhas.length
      ? `<ul class="ta-lista-tokens">${linhas.join("")}</ul>`
      : `<p class="ta-vazio">${t("GM.Empty")}</p>`;

    return [
      `<p class="ta-motivo">${t("GM.Hint")}</p>`,
      lista,
      `<footer class="ta-rodape">`,
      `<label class="ta-interruptor"><input type="checkbox" data-action="alternarJogadores"`,
      ctx.incluirJogadores ? " checked" : "", `> ${t("GM.ShowPlayers")}</label>`,
      `<button type="button" class="ta-botao-leve" data-action="atualizar">`,
      `<i class="fa-solid fa-rotate"></i> ${t("Assist.Refresh")}</button>`,
      `</footer>`,
    ].join("");
  }

  _replaceHTML(resultado, conteudo) { conteudo.innerHTML = resultado; }

  static async #abrir(_evento, alvo) {
    const token = canvas?.tokens?.get(alvo?.dataset?.tokenId);
    if (!token) return;
    token.control({ releaseOthers: true });
    abrirPainel(token);
  }

  static async #alternarJogadores() {
    this.#incluirJogadores = !this.#incluirJogadores;
    await this.render();
  }

  static async #atualizar() { await this.render(); }
}

let instancia = null;

export function abrirPainelGM() {
  if (instancia?.rendered) { instancia.close(); return null; }
  instancia ??= new GMTokenPanel();
  instancia.render({ force: true });
  return instancia;
}

/** Mantém a lista viva enquanto a janela está aberta. */
export function registrarAtualizacoesGM() {
  const redesenhar = () => { if (instancia?.rendered) instancia.render(); };
  for (const hook of ["createToken", "deleteToken", "updateToken", "canvasReady"]) {
    Hooks.on(hook, redesenhar);
  }
}
