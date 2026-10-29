/**
 * PERGUNTA DE SUSTENTAR NO INÍCIO DO TURNO — FASE 11 (pedido do Will, mesa de 2026-10-22).
 *
 * "Quando começa o turno ele deveria receber um pop-up para saber se vai
 * sustentar ou não; caso não sustente, ao final do turno os efeitos são
 * removidos e as imunidades aplicadas. Nesse pop-up aparecem quais os efeitos
 * que ele pode sustentar, e se ele tiver alguma habilidade que mantenha o
 * sustentar, que ela apareça."
 *
 * - Abre no início do turno de quem tem instâncias sustentáveis vivas, no
 *   cliente do DONO (jogador ativo; sem jogador, o Mestre).
 * - Uma linha por instância: Sustentar (1 ação) — repete a Destiny.
 * - Habilidades de `sustain.free` (Unbroken Litany): uma instância sustentada
 *   de graça, SEM Destiny.
 * - `sustain.all` (Eternal Litany) aparece como aviso: sustentar uma sustenta
 *   todas.
 * - O que não for sustentado não precisa de nada: o efeito dura "até o fim do
 *   seu próximo turno", o sistema o remove no fim DESTE turno e a imunidade
 *   nasce pelo vigia de fim de efeito.
 */

import { MODULE_ID, log, t, rotulo } from "../core/constants.js";
import { ActionCatalog } from "../core/ActionCatalog.js";
import { atende } from "../core/condicoes.js";
import * as Sustentar from "../core/Sustentar.js";

const { DialogV2 } = foundry.applications.api;
const esc = (v) => foundry.utils.escapeHTML(String(v ?? ""));

/** Quem responde: um jogador ativo dono do ator; senão o Mestre ativo. */
function devoPerguntar(ator) {
  const jogadores = game.users.filter((u) => u.active && !u.isGM && ator.testUserPermission(u, "OWNER"));
  if (jogadores.length) return jogadores.some((u) => u.isSelf);
  return game.users.activeGM?.isSelf ?? false;
}

async function perguntar(ator, token, adaptador) {
  const insts = Sustentar.instanciasDe(ator, adaptador).filter((i) => !i.noTeto && !i.jaNesteTurno);
  if (!insts.length) return;

  // habilidades que sustentam (dados do catálogo de cada ação)
  const livres = [];
  let todas = null;
  for (const i of insts) {
    const spec = ActionCatalog.obter(i.acao);
    for (const f of spec?.sustain?.free ?? []) {
      if (atende([f], { origem: ator, adaptador }).ok && !livres.some((x) => x.label === f.label)) livres.push(f);
    }
    if (!todas && spec?.sustain?.all && atende([spec.sustain.all], { origem: ator, adaptador }).ok) todas = spec.sustain.all;
  }

  const linha = (i, k) => {
    const destino = i.destino ? ` — Destiny: ${esc(rotulo(ActionCatalog.obter(i.acao)?.destinies?.[i.destino]?.label, i.destino))}` : "";
    const quem = i.alvos.map((a) => a.name).join(", ");
    return `<label style="display:block;margin:4px 0"><input type="checkbox" name="s${k}"> <b>${esc(i.nome)}</b>${destino}` +
      `<br><span style="font-size:0.85em;margin-left:22px">${esc(quem)}</span></label>`;
  };
  const opcoesLivres = livres.map((f, j) =>
    `<div class="form-group"><label>${esc(rotulo(f.label, f.label))}</label><select name="f${j}">` +
    `<option value="">—</option>${insts.map((i) => `<option value="${esc(i.id)}">${esc(i.nome)}</option>`).join("")}</select></div>`).join("");

  const escolha = await DialogV2.wait({
    window: { title: t("Sustain.PromptTitle", { nome: ator.name }) },
    content: `<p>${esc(t("Sustain.PromptHint"))}</p>${insts.map(linha).join("")}` +
      (livres.length ? `<hr><p><b>${esc(t("Sustain.FreeHeader"))}</b></p>${opcoesLivres}` : "") +
      (todas ? `<p style="font-size:0.9em"><i>${esc(rotulo(todas.label, todas.label))}</i></p>` : ""),
    buttons: [
      { action: "ok", label: t("Sustain.PromptOk"), default: true, callback: (_e, b) => ({
        pagas: insts.filter((_, k) => b.form.elements[`s${k}`]?.checked).map((i) => i.id),
        livres: livres.map((_, j) => b.form.elements[`f${j}`]?.value).filter(Boolean),
      }) },
      { action: "nada", label: t("Sustain.PromptNone"), callback: () => ({ pagas: [], livres: [] }) },
    ],
    rejectClose: false,
  }).catch(() => null);
  if (!escolha) return;

  for (const id of escolha.livres) {
    if (escolha.pagas.includes(id)) continue;
    await Sustentar.sustentar(id, { origem: ator, origemToken: token, adaptador, semDestino: true, cascata: false });
  }
  for (const id of escolha.pagas) {
    await Sustentar.sustentar(id, { origem: ator, origemToken: token, adaptador });
  }
  const sobram = insts.filter((i) => !escolha.pagas.includes(i.id) && !escolha.livres.includes(i.id) && !todas);
  if (sobram.length) ui.notifications?.info(t("Sustain.WillEnd", { nomes: sobram.map((i) => i.nome).join(", ") }));
}

export function registrarPerguntaDeSustentar() {
  Hooks.on("combatTurnChange", (combat, _anterior, atual) => {
    try {
      const combatente = combat.combatants.get(atual?.combatantId) ?? combat.combatant;
      const ator = combatente?.actor;
      if (!ator || !devoPerguntar(ator)) return;
      const adaptador = game.modules.get(MODULE_ID)?.api?.adapter;
      // um instante: o sistema processa o início do turno (expirações) antes
      setTimeout(() => perguntar(ator, combatente.token?.object ?? ator.getActiveTokens?.()[0] ?? null, adaptador)
        .catch((err) => log.error("pergunta de sustentar:", err?.message ?? err)), 600);
    } catch (err) {
      log.error("pergunta de sustentar:", err?.message ?? err);
    }
  });
  log.debug("pergunta de sustentar armada");
}
