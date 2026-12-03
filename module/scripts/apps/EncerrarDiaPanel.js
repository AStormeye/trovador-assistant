/**
 * Painel "Encerrar o Dia" — a rotina de fim de dia, conduzida pelo Mestre.
 *
 *   TELA 1  party + membros          (1.7.0-a)
 *   TELA 2  comida (ceia)            (1.7.0-b)
 *   TELA 3  vigília & descanso       (1.8.0)
 *
 * TELA 3: o Mestre marca quem fica de vigília; o painel calcula a NOITE mínima
 * para todos descansarem (decisão do Will: 8h para todos) e desenha a barra de
 * preenchimento, que ele reordena. Fórmula com W vigias e turnos iguais:
 *   noite = R·W/(W−1),  turno = R/(W−1)   (R = descanso exigido).
 * W = 1: o único vigia não descansa (não recupera). W = 0: noite = R, sem escala.
 * Quem descansar abaixo de R NÃO recupera (decisão g).
 *
 * Padrão dos painéis (ApplicationV2 cru): `_prepareContext` / `_renderHTML` /
 * `_replaceHTML` / `actions`. Lógica de PF2e no adaptador; fecho em FimDeDia.
 */

import { MODULE_ID, SETTINGS, log, setting, t } from "../core/constants.js";
import { TimeService } from "../core/TimeService.js";
import { concluirRotina } from "../core/FimDeDia.js";

const { ApplicationV2 } = foundry.applications.api;
const esc = (v) => foundry.utils.escapeHTML(String(v ?? ""));
const r1 = (x) => Math.round((Number(x) || 0) * 10) / 10;

function partiesDoMundo() { return game.actors?.filter?.((a) => a.type === "party") ?? []; }
function adaptadorAtivo() { return game.modules.get(MODULE_ID)?.api?.adapter ?? null; }

function hhmm(seg, u) {
  const sph = u.secondsPerHour, spm = u.secondsPerMinute, hpd = Math.max(1, u.hoursPerDay);
  const h = Math.floor(seg / sph) % hpd;
  const m = Math.floor((seg % sph) / spm);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export class EncerrarDiaPanel extends ApplicationV2 {
  #etapa = "party";                 // "party" | "comida" | "descanso"
  #partyId = null;
  #selecionados = null;             // Set<string>
  #resolucoes = new Map();          // actorId -> "comeu"|"permissao"|"penalidade"
  #vigias = new Set();              // actorId dos que ficam de vigília
  #ordem = null;                    // array de actorId (sequência da escala)

  static DEFAULT_OPTIONS = {
    id: "trovador-encerrar-dia",
    classes: ["trovador-assistant", "ta-fim-de-dia"],
    tag: "div",
    window: { title: "TROVADOR-ASSISTANT.FimDeDia.Title", icon: "fa-solid fa-campground", resizable: true },
    position: { width: 440, height: "auto" },
    actions: {
      trocarParty: EncerrarDiaPanel.#trocarParty,
      alternarMembro: EncerrarDiaPanel.#alternarMembro,
      irComida: EncerrarDiaPanel.#irComida,
      voltarParty: EncerrarDiaPanel.#voltarParty,
      resolver: EncerrarDiaPanel.#resolver,
      irDescanso: EncerrarDiaPanel.#irDescanso,
      voltarComida: EncerrarDiaPanel.#voltarComida,
      alternarVigia: EncerrarDiaPanel.#alternarVigia,
      subirVigia: EncerrarDiaPanel.#subirVigia,
      descerVigia: EncerrarDiaPanel.#descerVigia,
      concluir: EncerrarDiaPanel.#concluir,
    },
  };

  #partyAtual() {
    const todas = partiesDoMundo();
    if (this.#partyId) return todas.find((p) => p.id === this.#partyId) ?? game.actors?.party ?? todas[0] ?? null;
    return game.actors?.party ?? todas[0] ?? null;
  }
  #atoresSelecionados() {
    return [...(this.#selecionados ?? [])].map((id) => game.actors?.get(id)).filter(Boolean);
  }
  #ordemAtores() {
    const atores = this.#atoresSelecionados();
    if (this.#ordem === null) this.#ordem = atores.map((a) => a.id);
    const porId = new Map(atores.map((a) => [a.id, a]));
    const ord = this.#ordem.filter((id) => porId.has(id));
    for (const a of atores) if (!ord.includes(a.id)) ord.push(a.id); // novos entram no fim
    this.#ordem = ord;
    return ord.map((id) => porId.get(id));
  }

  /** Calcula a noite mínima, os turnos e quem recupera. */
  #calcularPlano() {
    const atores = this.#ordemAtores();
    const vigiasOrd = this.#ordem.filter((id) => this.#vigias.has(id));
    const W = vigiasOrd.length;
    const Rh = Math.max(1, Number(setting(SETTINGS.REST_HOURS, 8)) || 8);

    let Th, shiftH, naoRecuperam = [];
    if (W === 0) { Th = Rh; shiftH = 0; }
    else if (W === 1) { Th = Rh; shiftH = Rh; naoRecuperam = [vigiasOrd[0]]; }
    else { Th = Rh * W / (W - 1); shiftH = Th / W; }

    const u = TimeService.units();
    const ceia = ((TimeService.now() % u.secondsPerDay) + u.secondsPerDay) % u.secondsPerDay;
    const shiftSeg = shiftH * u.secondsPerHour;
    const turnos = vigiasOrd.map((id, i) => ({
      id, nome: game.actors?.get(id)?.name ?? "?",
      ini: hhmm((ceia + i * shiftSeg) % u.secondsPerDay, u),
      fim: hhmm((ceia + (i + 1) * shiftSeg) % u.secondsPerDay, u),
    }));
    return {
      W, Rh, Th, shiftH, turnos,
      naoRecuperam,
      descansam: atores.map((a) => a.id).filter((id) => !naoRecuperam.includes(id)),
      duracaoNoiteSeg: Th * u.secondsPerHour,
    };
  }

  async _prepareContext() {
    if (this.#etapa === "comida") return this.#contextoComida();
    if (this.#etapa === "descanso") return this.#contextoDescanso();
    return this.#contextoParty();
  }

  #contextoParty() {
    const party = this.#partyAtual();
    const membros = party?.members ?? [];
    if (this.#selecionados === null) this.#selecionados = new Set(membros.map((m) => m.id));
    return {
      etapa: "party", temParty: !!party,
      parties: partiesDoMundo().map((p) => ({ id: p.id, nome: p.name, ativa: p === party })),
      membros: membros.map((m) => ({ id: m.id, nome: m.name, img: m.img, marcado: this.#selecionados.has(m.id) })),
      nSelecionados: this.#selecionados.size,
    };
  }

  #contextoComida() {
    const ad = adaptadorAtivo();
    const linhas = this.#atoresSelecionados().map((a) => {
      const estado = ad?.estadoDeComida?.(a) ?? { diasSemComer: 0, faminto: false };
      const alimentos = ad?.alimentosDe?.(a) ?? [];
      return { id: a.id, nome: a.name, img: a.img, estado, alimentos, temComida: alimentos.length > 0,
               resolucao: this.#resolucoes.get(a.id) ?? null };
    });
    return { etapa: "comida", semAdaptador: !ad, linhas, total: linhas.length,
             resolvidos: linhas.filter((l) => l.resolucao).length };
  }

  #contextoDescanso() {
    const plano = this.#calcularPlano();
    const linhas = this.#ordemAtores().map((a) => ({
      id: a.id, nome: a.name, img: a.img,
      vigia: this.#vigias.has(a.id),
      recupera: !plano.naoRecuperam.includes(a.id),
    }));
    return {
      etapa: "descanso", W: plano.W, Th: r1(plano.Th), shiftH: r1(plano.shiftH),
      turnos: plano.turnos, avisoUmVigia: plano.W === 1, linhas,
    };
  }

  async _renderHTML(ctx) {
    if (ctx.etapa === "comida") return this.#htmlComida(ctx);
    if (ctx.etapa === "descanso") return this.#htmlDescanso(ctx);
    return this.#htmlParty(ctx);
  }

  #htmlParty(ctx) {
    if (!ctx.temParty) return `<p class="ta-vazio">${t("FimDeDia.SemParty")}</p>`;
    const opcoes = ctx.parties.map((p) => `<option value="${esc(p.id)}"${p.ativa ? " selected" : ""}>${esc(p.nome)}</option>`).join("");
    const itens = ctx.membros.map((m) =>
      `<li class="ta-fim-membro"><label><input type="checkbox" data-action="alternarMembro" data-id="${esc(m.id)}"${m.marcado ? " checked" : ""}>` +
      `<img src="${esc(m.img ?? "")}" alt=""> <span>${esc(m.nome)}</span></label></li>`).join("");
    return [
      `<p class="ta-motivo">${t("FimDeDia.Passo1")}</p>`,
      `<div class="ta-fim-party"><label>${t("FimDeDia.Party")} <select data-action="trocarParty">${opcoes}</select></label></div>`,
      `<ul class="ta-fim-membros">${itens || `<li class="ta-vazio">${t("FimDeDia.SemMembros")}</li>`}</ul>`,
      `<footer class="ta-rodape"><button type="button" class="ta-botao" data-action="irComida"${ctx.nSelecionados ? "" : " disabled"}>`,
      `${t("FimDeDia.Proceder")} (${ctx.nSelecionados}) <i class="fa-solid fa-arrow-right"></i></button></footer>`,
    ].join("");
  }

  #htmlComida(ctx) {
    if (ctx.semAdaptador) return `<p class="ta-vazio">${t("FimDeDia.SemAdaptador")}</p>`;
    const linhas = ctx.linhas.map((l) => {
      const badge = l.resolucao ? `<span class="ta-fim-res" data-res="${l.resolucao}">${t(`FimDeDia.Res.${l.resolucao}`)}</span>` : "";
      const estado = l.estado.faminto ? `<span class="ta-fim-estado" data-tooltip="${t("FimDeDia.DiasSemComer", { n: l.estado.diasSemComer })}"><i class="fa-solid fa-utensil-slash"></i> ${l.estado.diasSemComer}</span>` : "";
      const sel = l.temComida
        ? `<select class="ta-fim-alimento">${l.alimentos.map((al) => `<option value="${esc(al.id)}">${esc(al.nome)} (${al.quantidade})</option>`).join("")}</select>`
        : `<span class="ta-fim-semcomida">${t("FimDeDia.SemComida")}</span>`;
      const botoes = l.resolucao ? "" : [
        `<button type="button" class="ta-botao-leve" data-action="resolver" data-ator="${esc(l.id)}" data-tipo="comer"${l.temComida ? "" : " disabled"} data-tooltip="${t("FimDeDia.Comer")}"><i class="fa-solid fa-drumstick-bite"></i></button>`,
        `<button type="button" class="ta-botao-leve" data-action="resolver" data-ator="${esc(l.id)}" data-tipo="permissao" data-tooltip="${t("FimDeDia.Permissao")}"><i class="fa-solid fa-user-check"></i></button>`,
        `<button type="button" class="ta-botao-leve" data-action="resolver" data-ator="${esc(l.id)}" data-tipo="penalidade" data-tooltip="${t("FimDeDia.Penalidade")}"><i class="fa-solid fa-triangle-exclamation"></i></button>`,
      ].join("");
      return `<li class="ta-fim-linha" data-ator="${esc(l.id)}" data-resolvido="${!!l.resolucao}"><img src="${esc(l.img ?? "")}" alt="">` +
        `<span class="ta-fim-nome">${esc(l.nome)} ${estado}</span><span class="ta-fim-acoes">${badge || sel}${badge ? "" : botoes}</span></li>`;
    }).join("");
    const todos = ctx.total > 0 && ctx.resolvidos === ctx.total;
    return [
      `<p class="ta-motivo">${t("FimDeDia.Passo2")}</p>`,
      `<ul class="ta-fim-comida">${linhas}</ul>`,
      `<footer class="ta-rodape">`,
      `<button type="button" class="ta-botao-leve" data-action="voltarParty"><i class="fa-solid fa-arrow-left"></i> ${t("FimDeDia.Voltar")}</button>`,
      `<button type="button" class="ta-botao" data-action="irDescanso"${todos ? "" : " disabled"}>${t("FimDeDia.Continuar")} (${ctx.resolvidos}/${ctx.total}) <i class="fa-solid fa-arrow-right"></i></button>`,
      `</footer>`,
    ].join("");
  }

  #htmlDescanso(ctx) {
    const barra = ctx.W === 0
      ? `<div class="ta-fim-barra sono">${t("FimDeDia.SemVigia", { t: ctx.Th })}</div>`
      : `<div class="ta-fim-barra">${ctx.turnos.map((tu) =>
          `<div class="ta-fim-turno" style="flex:1" data-tooltip="${esc(tu.nome)}: ${tu.ini}–${tu.fim}"><span>${esc(tu.nome)}</span><small>${tu.ini}–${tu.fim}</small></div>`).join("")}</div>`;
    const lista = ctx.linhas.map((l, i) => [
      `<li class="ta-fim-vlinha" data-ator="${esc(l.id)}">`,
      `<label class="ta-fim-vcheck"><input type="checkbox" data-action="alternarVigia" data-id="${esc(l.id)}"${l.vigia ? " checked" : ""}> <i class="fa-solid fa-eye"></i></label>`,
      `<img src="${esc(l.img ?? "")}" alt=""><span class="ta-fim-nome">${esc(l.nome)}</span>`,
      `<span class="ta-fim-rec" data-recupera="${l.recupera}">${l.recupera ? t("FimDeDia.Recupera") : t("FimDeDia.NaoRecupera")}</span>`,
      l.vigia ? `<span class="ta-fim-mover"><button type="button" class="ta-botao-leve" data-action="subirVigia" data-id="${esc(l.id)}"${i === 0 ? " disabled" : ""} data-tooltip="${t("FimDeDia.Subir")}"><i class="fa-solid fa-arrow-up"></i></button>` +
        `<button type="button" class="ta-botao-leve" data-action="descerVigia" data-id="${esc(l.id)}"${i === ctx.linhas.length - 1 ? " disabled" : ""} data-tooltip="${t("FimDeDia.Descer")}"><i class="fa-solid fa-arrow-down"></i></button></span>` : "",
      `</li>`,
    ].join("")).join("");
    return [
      `<p class="ta-motivo">${t("FimDeDia.Passo3")}</p>`,
      `<p class="ta-fim-resumo-noite">${t("FimDeDia.NoiteResumo", { t: ctx.Th, s: ctx.shiftH, w: ctx.W })}</p>`,
      barra,
      ctx.avisoUmVigia ? `<p class="ta-aviso">${t("FimDeDia.AvisoUmVigia")}</p>` : "",
      `<ul class="ta-fim-vigias">${lista}</ul>`,
      `<footer class="ta-rodape">`,
      `<button type="button" class="ta-botao-leve" data-action="voltarComida"><i class="fa-solid fa-arrow-left"></i> ${t("FimDeDia.Voltar")}</button>`,
      `<button type="button" class="ta-botao" data-action="concluir"><i class="fa-solid fa-check"></i> ${t("FimDeDia.Concluir")}</button>`,
      `</footer>`,
    ].join("");
  }

  _replaceHTML(resultado, conteudo) { conteudo.innerHTML = resultado; }

  // --- tela 1 ---
  static async #trocarParty(_e, alvo) {
    this.#partyId = alvo?.value ?? alvo?.closest?.("select")?.value ?? null;
    this.#selecionados = null; this.#resolucoes.clear(); this.#vigias.clear(); this.#ordem = null;
    await this.render();
  }
  static async #alternarMembro(_e, alvo) {
    const id = alvo?.dataset?.id; if (!id) return;
    this.#selecionados ??= new Set();
    if (alvo.checked) this.#selecionados.add(id); else this.#selecionados.delete(id);
    const b = this.element?.querySelector?.('[data-action="irComida"]');
    if (b) { b.disabled = this.#selecionados.size === 0; b.innerHTML = `${t("FimDeDia.Proceder")} (${this.#selecionados.size}) <i class="fa-solid fa-arrow-right"></i>`; }
  }
  static async #irComida() { if (this.#selecionados?.size) { this.#etapa = "comida"; await this.render(); } }

  // --- tela 2 ---
  static async #voltarParty() { this.#etapa = "party"; await this.render(); }
  static async #resolver(_e, alvo) {
    const id = alvo?.dataset?.ator, tipo = alvo?.dataset?.tipo;
    const ator = game.actors?.get(id), ad = adaptadorAtivo();
    if (!ator || !ad) return;
    try {
      if (tipo === "comer") {
        const item = ator.items?.get(alvo.closest(".ta-fim-linha")?.querySelector(".ta-fim-alimento")?.value);
        if (!item) return;
        await ad.consumirAlimento(ator, item); this.#resolucoes.set(id, "comeu");
      } else if (tipo === "permissao") { await ad.declararAlimentado(ator); this.#resolucoes.set(id, "permissao"); }
      else if (tipo === "penalidade") { await ad.marcarSemComer(ator); this.#resolucoes.set(id, "penalidade"); }
    } catch (err) { log.error("falha ao resolver comida:", err?.message ?? err); ui.notifications?.error(t("FimDeDia.FalhaResolver")); }
    await this.render();
  }
  static async #irDescanso() { this.#etapa = "descanso"; await this.render(); }

  // --- tela 3 ---
  static async #voltarComida() { this.#etapa = "comida"; await this.render(); }
  static async #alternarVigia(_e, alvo) {
    const id = alvo?.dataset?.id; if (!id) return;
    if (alvo.checked) this.#vigias.add(id); else this.#vigias.delete(id);
    await this.render();
  }
  static async #subirVigia(_e, alvo) { await this.#mover(alvo?.dataset?.id, -1); }
  static async #descerVigia(_e, alvo) { await this.#mover(alvo?.dataset?.id, +1); }
  async #mover(id, dir) {
    this.#ordemAtores();
    const i = this.#ordem.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= this.#ordem.length) return;
    [this.#ordem[i], this.#ordem[j]] = [this.#ordem[j], this.#ordem[i]];
    await this.render();
  }

  static async #concluir() {
    const atores = this.#atoresSelecionados();
    const resolucoes = new Map(this.#resolucoes);
    const plano = this.#calcularPlano();
    await this.close();
    try { await concluirRotina({ atores, resolucoes, plano }); }
    catch (e) { log.error("concluir rotina falhou:", e?.message ?? e); ui.notifications?.error(t("FimDeDia.FalhaConcluir")); }
  }
}

let instancia = null;

/** Abre (ou traz à frente) o painel de fim de dia. */
export function abrirEncerrarDia() {
  instancia ??= new EncerrarDiaPanel();
  instancia.render({ force: true });
  return instancia;
}
