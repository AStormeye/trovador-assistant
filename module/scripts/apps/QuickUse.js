/**
 * USO PELA FICHA — FASE 11 (pedido do Will na mesa de 2026-10-22).
 *
 * "Quando o personagem realiza o Pronounce, deveria aparecer a caixa de
 * escolhas: 1 ou 2 ações, qual o efeito e se há algum Destiny, e aplicar."
 *
 * Toda ação do catálogo com `promptOnUse: true` ganha isto: o jogador usa a
 * ação na ficha (o card vai ao chat, como sempre) e o Assistant abre, no
 * cliente de quem usou, a sequência curta:
 *   1. variante (ex.: Blessing ◆ / ◆◆, Malediction ◆ / ◆◆);
 *   2. alvos — automáticos quando dá (todos os elegíveis, ou o alvo marcado),
 *      lista com o motivo de cada um quando não dá;
 *   3. Destiny, quando a variante tem;
 *   4. aplica efeito, recargas e Destiny — SEM postar o card de novo.
 * O painel continua existindo para tudo o mais; isto é o atalho.
 */

import { MODULE_ID, log, t, rotulo } from "../core/constants.js";
import { ActionCatalog } from "../core/ActionCatalog.js";
import { CooldownRegistry } from "../core/CooldownRegistry.js";
import { resolver as resolverAlvos } from "../core/TargetResolver.js";
import { TimeService } from "../core/TimeService.js";
import * as Destinos from "../core/Destinos.js";

const { DialogV2 } = foundry.applications.api;
const esc = (v) => foundry.utils.escapeHTML(String(v ?? ""));

function specDoItem(item, adaptador) {
  const slug = adaptador?.itemSlug?.(item) ?? item?.slug;
  if (!slug) return null;
  return ActionCatalog.ativas.find((s) => s.promptOnUse && (s.match?.slugs ?? []).includes(slug)) ?? null;
}

async function escolherVariante(base) {
  if (!base.variants?.length) return base;
  const botoes = base.variants.map((v) => ({ action: v.id, label: rotulo(v.label, v.id), callback: () => v.id }));
  botoes.push({ action: "cancelar", label: t("Destiny.Cancel"), callback: () => null });
  const id = await DialogV2.wait({
    window: { title: rotulo(base.label, base.id) },
    content: `<p>${esc(t("Quick.PickVariant"))}</p>`,
    buttons: botoes, rejectClose: false,
  }).catch(() => null);
  return id ? ActionCatalog.comVariante(base, id) : null;
}

async function escolherAlvos(spec, resultado) {
  const elegiveis = resultado.elegiveis;
  const max = resultado.maxAlvos;
  if (spec.targeting?.rangeType === "self") return [];
  // todos os elegíveis (Blessing, emanações): nada a perguntar
  if (!Number.isFinite(max) && elegiveis.length) return elegiveis;
  // o alvo marcado no mapa, se for elegível e couber
  const marcados = elegiveis.filter((c) => game.user.targets?.has?.(c.token) || [...(game.user.targets ?? [])].some((tk) => tk.id === c.tokenId));
  if (marcados.length && marcados.length <= max) return marcados;
  if (elegiveis.length === 1 && max >= 1) return elegiveis;
  if (!resultado.candidatos.length) return [];
  const linhas = resultado.candidatos.map((c, i) =>
    `<label style="display:flex;gap:6px;align-items:center;opacity:${c.blocked ? 0.55 : 1}">` +
    `<input type="checkbox" name="a${i}" ${c.blocked ? "disabled" : ""} ${!c.blocked && i < max ? "" : ""}>` +
    `<img src="${esc(c.img)}" width="28" height="28" style="border:none"> <b>${esc(c.name)}</b>` +
    (c.reason ? ` <span style="font-size:0.85em">— ${esc(c.reason)}</span>` : "") + `</label>`).join("");
  const marcadosIdx = await DialogV2.wait({
    window: { title: rotulo(spec.label, spec.id) },
    content: `<p>${esc(Number.isFinite(max) ? t("Quick.PickTargets", { n: max }) : t("Quick.PickTargetsAll"))}</p>${linhas}`,
    buttons: [
      { action: "ok", label: t("Destiny.Confirm"), default: true,
        callback: (_e, b) => resultado.candidatos.map((_, i) => b.form.elements[`a${i}`]?.checked ? i : -1).filter((i) => i >= 0) },
      { action: "cancelar", label: t("Destiny.Cancel"), callback: () => null },
    ],
    rejectClose: false,
  }).catch(() => null);
  if (!marcadosIdx) return null;
  return marcadosIdx.map((i) => resultado.candidatos[i]).slice(0, Number.isFinite(max) ? max : undefined);
}

/** A sequência inteira. Devolve true se aplicou. */
export async function usarPelaFicha(ator, item) {
  const adaptador = game.modules.get(MODULE_ID)?.api?.adapter;
  const base = specDoItem(item, adaptador);
  if (!base || !adaptador) return false;
  const token = ator.getActiveTokens?.(true, false)?.[0] ?? null;
  if (!token) { ui.notifications?.warn(t("Quick.NoToken", { nome: ator.name })); return false; }

  let spec = await escolherVariante(base);
  if (!spec) return false;

  const resultado = resolverAlvos(token, spec.targeting ?? {}, { adapter: adaptador, spec });
  const escolhidos = await escolherAlvos(spec, resultado);
  if (escolhidos === null) return false;
  const bloqueados = (escolhidos ?? []).filter((c) => c.blocked);
  if (bloqueados.length) {
    ui.notifications?.warn(t("Assist.BlockedTargetsWhy", { detalhe: bloqueados.map((c) => `${c.name} (${c.reason})`).join("; "), alcance: resultado.alcance, unidade: canvas?.grid?.units ?? "ft" }));
    return false;
  }
  if (spec.targeting?.rangeType !== "self" && !escolhidos.length) {
    const detalhe = resultado.candidatos.slice(0, 4).map((c) => `${c.name} (${c.reason ?? t(`Assist.Status.${c.status}`)})`).join("; ");
    ui.notifications?.warn(detalhe ? t("Assist.NoEligibleTarget", { detalhe, alcance: resultado.alcance, unidade: canvas?.grid?.units ?? "ft" }) : t("Assist.SelectTargetFirst"));
    return false;
  }

  let destino = null;
  if (spec.destinyOf) {
    destino = await Destinos.escolher(spec, { origem: ator, origemToken: token, adaptador, resultado, escolhidos });
    if (destino === false) return false;
    if (destino) spec = { ...spec, _destino: { id: destino.id } };
  }

  const inicio = TimeService.now();
  const saida = await adaptador.resolve(ator, spec, escolhidos, { semVia: true });
  if (spec.effectUuid && spec.cooldowns?.length && saida?.efeitos && saida.efeitos.aplicados === 0) {
    ui.notifications?.warn(t("Assist.NoEffectApplied", { acao: rotulo(spec.label, spec.id),
      motivo: saida.efeitos.pulados ? t("Assist.AlreadyHadEffect") : t("Assist.EffectRefused") }));
    return false;
  }
  const itemDoc = adaptador.actionItem?.(ator, spec) ?? item;
  for (const id of spec.cooldowns ?? []) {
    const def = CooldownRegistry.definicao(id);
    if (!def || def.anchor === "effect-end" || def.applyOn?.length) continue;
    const destinos = def.appliesTo === "origin" ? [{ actor: ator }] : (escolhidos.length ? escolhidos : [{ actor: ator }]);
    for (const c of destinos) {
      try { await CooldownRegistry.aplicar(id, { origem: ator, alvo: c.actor, adaptador, inicioEm: inicio, item: itemDoc }); }
      catch (err) { log.error(`ficha: cooldown ${id}:`, err?.message ?? err); }
    }
  }
  if (destino) {
    await Destinos.executar(destino, {
      origem: ator, origemToken: token, adaptador, spec,
      primarios: escolhidos.map((c) => c.actor).filter(Boolean),
      secundario: destino.secundario?.actor ?? null,
      instancia: saida?.efeitos?.instancia ?? null,
    });
  }
  ui.notifications?.info(t("Quick.Applied", { acao: rotulo(spec.label, spec.id), n: saida?.efeitos?.aplicados ?? 0 }));
  return true;
}

export function registrarUsoPelaFicha() {
  Hooks.on("createChatMessage", (msg) => {
    try {
      if (!msg.isAuthor) return;
      if (msg.flags?.pf2e?.context) return;                    // rolagens não
      const item = msg.item;
      const ator = msg.actor ?? item?.actor;
      if (!item || !ator) return;
      const adaptador = game.modules.get(MODULE_ID)?.api?.adapter;
      if (adaptador?.usedByAssistant?.(ator)) return;          // card postado pelo próprio Assistant
      if (!specDoItem(item, adaptador)) return;
      usarPelaFicha(ator, item).catch((err) => log.error("uso pela ficha:", err?.message ?? err));
    } catch (err) {
      log.error("uso pela ficha:", err?.message ?? err);
    }
  });
  log.debug("uso pela ficha armado");
}
