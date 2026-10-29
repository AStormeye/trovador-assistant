/**
 * Instâncias sustentáveis e Strike de Destiny no PF2e — FASE 9b.
 * O núcleo (`core/Sustentar.js`, `core/Destinos.js`) decide; aqui se escreve.
 * Tudo que muda documento passa pelo GM eleito (D7).
 */

import { FLAG_SCOPE, log, t } from "../../core/constants.js";
import { SocketBridge } from "../../core/SocketBridge.js";
import { aplicarUuid } from "./effects.js";
import { aplicarPorGrau } from "./outcomes.js";
import { atoresAlcancaveis } from "./origem.js";

const instDe = (e) => e?.flags?.[FLAG_SCOPE]?.instancia ?? null;

/** Efeitos vivos marcados com uma instância desta origem. */
export function efeitosDeInstancia(origem) {
  if (!origem) return [];
  const saida = [];
  for (const ator of atoresAlcancaveis()) {
    for (const efeito of ator.itemTypes?.effect ?? []) {
      const instancia = instDe(efeito);
      if (!instancia || instancia.origem !== origem.uuid || efeito.isExpired) continue;
      saida.push({ ator, efeito, instancia });
    }
  }
  return saida;
}

/** Iniciativa da ORIGEM no combate (é ela que o sistema compara para vencer o efeito). */
function iniciativaDe(origem) {
  const c = game.combat;
  if (!c) return null;
  return c.combatants.find((x) => x.actor?.uuid === origem?.uuid || x.actorId === origem?.id)?.initiative
      ?? c.combatant?.initiative ?? null;
}

/** Aplica um efeito (com marca de instância, se houver) pelo GM. */
export async function aplicarEfeito(uuid, atores, { origem, valor = null, porOrigem = false, instancia = null } = {}) {
  return SocketBridge.executeAsGM("efeito.aplicar", {
    uuid, atoresUuid: atores.map((a) => a.uuid), origemUuid: origem?.uuid ?? null,
    valor, porOrigem, instancia,
  });
}

/**
 * Abre a Strike do sistema (decisão P5: o jogador clica; MAP e modificadores
 * são do sistema). `weapon: "deity-favored"` = arma favorita da deidade.
 * Devolve a mensagem do ataque (com o grau) ou null.
 */
export async function abrirStrike(origem, alvo, { weapon = null, titulo = "" } = {}) {
  const favoritas = origem?.deity?.system?.weapons ?? [];
  const strikes = (origem?.system?.actions ?? []).filter((a) => {
    if (a.type !== "strike" || !a.item || !a.variants?.length) return false;
    if (weapon !== "deity-favored") return true;
    const base = a.item.baseType ?? a.item.system?.baseItem ?? null;
    return !!base && favoritas.includes(base);
  });
  if (!strikes.length) {
    ui.notifications?.warn(t("Destiny.NoFavoredWeapon", { nome: origem?.name ?? "?" }));
    return null;
  }

  const botoes = [];
  strikes.forEach((s, i) => s.variants.forEach((v, j) => botoes.push({
    action: `s${i}v${j}`, label: `${s.label} ${v.label}`, callback: () => [i, j],
  })));
  botoes.push({ action: "cancelar", label: t("Destiny.Cancel"), callback: () => null });

  const { DialogV2 } = foundry.applications.api;
  const escolha = await DialogV2.wait({
    window: { title: titulo || t("Destiny.Strike") },
    content: `<p>${t("Destiny.StrikeHint", { alvo: foundry.utils.escapeHTML(alvo?.name ?? "?") })}</p>`,
    buttons: botoes, rejectClose: false,
  }).catch(() => null);
  if (!Array.isArray(escolha)) return null;

  const tk = alvo?.getActiveTokens?.(true, false)?.[0] ?? null;
  if (tk) {
    try { game.user.updateTokenTargets?.([tk.id]); } catch { /* sem alvo marcado: o card fica sem grau */ }
  }

  const resultado = new Promise((resolve) => {
    const relogio = setTimeout(() => { Hooks.off("createChatMessage", id); resolve(null); }, 120000);
    const id = Hooks.on("createChatMessage", (msg) => {
      const ctx = msg.flags?.pf2e?.context;
      if (ctx?.type !== "attack-roll") return;
      const doAtor = msg.actor?.id ?? ChatMessage.getSpeakerActor?.(msg.speaker ?? {})?.id;
      if (doAtor !== origem.id) return;
      clearTimeout(relogio); Hooks.off("createChatMessage", id); resolve(msg);
    });
  });
  const [i, j] = escolha;
  await strikes[i].variants[j].roll({});
  return resultado;
}

export function aplicarGrau(ator, specLike, alvos, msg) { return aplicarPorGrau(ator, specLike, alvos, msg); }

export function registrarInstancias() {
  SocketBridge.register("efeito.aplicar", async (p) => {
    const origem = p.origemUuid ? await fromUuid(p.origemUuid).catch(() => null) : null;
    const atores = [];
    for (const u of p.atoresUuid ?? []) { const a = await fromUuid(u).catch(() => null); if (a) atores.push(a); }
    return aplicarUuid(p.uuid, atores, {
      origem, valor: p.valor, porOrigem: p.porOrigem === true,
      marcas: p.instancia ? { instancia: p.instancia } : null, etiqueta: "destiny",
    });
  });

  SocketBridge.register("instancia.sustentar", async (p) => {
    const origem = p.origemUuid ? await fromUuid(p.origemUuid).catch(() => null) : null;
    const agora = game.time.worldTime;
    const iniciativa = iniciativaDe(origem);
    let n = 0;
    for (const { ator, efeito, instancia } of efeitosDeInstancia(origem)) {
      if (instancia.id !== p.id) continue;
      await efeito.update({
        "system.start": { value: agora, initiative: iniciativa },
        [`flags.${FLAG_SCOPE}.instancia.sustentadoEm`]: p.chave,
      });
      n++;
      log.debug(`sustentar: ${efeito.name} em ${ator.name} renovado`);
    }
    return n;
  });

  SocketBridge.register("instancia.remover", async (p) => {
    let n = 0;
    for (const u of p.atoresUuid ?? []) {
      const ator = await fromUuid(u).catch(() => null);
      if (!ator) continue;
      const ids = (ator.itemTypes?.effect ?? [])
        .filter((e) => instDe(e)?.id === p.id && (!p.papel || instDe(e)?.papel === p.papel))
        .map((e) => e.id);
      if (ids.length) { await ator.deleteEmbeddedDocuments("Item", ids); n += ids.length; }
    }
    return n;
  });
  log.debug("instâncias sustentáveis armadas");
}
