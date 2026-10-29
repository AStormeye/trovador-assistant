/**
 * DESTINY — FASE 9b (E5 + E9).
 *
 * Uma Destiny é um pedaço extra que se acrescenta a uma ação de 2 ações e que
 * se REPETE cada vez que a ação é sustentada. Tudo vem do dado (`destinies` no
 * ActionSpec, `destinyOf` na variante); este arquivo só sabe executar passos:
 *
 *   apply   → aplica um efeito em primary | secondary | origin
 *   join    → o alvo secundário passa a ser afetado pela ação principal
 *             ("as if it were Anointed and not immune": a Faith do Herald)
 *   strike  → abre a Strike do SISTEMA com a arma indicada; o grau aplica
 *             `outcomes` (Ruin: frightened 1 no acerto, 2 no crítico)
 *   note    → escreve no chat o que a regra manda e a pessoa faz (Step, etc.)
 *
 * Nenhum nome de Destiny aparece aqui (R4). Nada de Pathfinder também (D2):
 * Strike, efeito e grau são do adaptador.
 */

import { log, t, rotulo } from "./constants.js";
import { atende } from "./condicoes.js";
import { resolver as resolverAlvos } from "./TargetResolver.js";

const { DialogV2 } = foundry.applications.api;
const esc = (v) => foundry.utils.escapeHTML(String(v ?? ""));

/** As Destinies que esta origem TEM para a variante ativa. */
export function disponiveis(spec, origem, adaptador) {
  const tipo = spec?.destinyOf;
  if (!tipo) return [];
  return Object.entries(spec.destinies ?? {})
    .filter(([, d]) => d.of === tipo && atende(d.requirements, { origem, adaptador }).ok)
    .map(([id, d]) => ({ id, ...d }));
}

async function perguntar(titulo, opcoes, { nenhum = null } = {}) {
  const linhas = [
    ...(nenhum ? [`<option value="">${esc(nenhum)}</option>`] : []),
    ...opcoes.map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`),
  ].join("");
  try {
    return await DialogV2.wait({
      window: { title: titulo },
      content: `<div class="form-group"><select name="escolha" style="width:100%">${linhas}</select></div>`,
      buttons: [
        { action: "ok", label: t("Destiny.Confirm"), default: true,
          callback: (_e, botao) => botao.form.elements.escolha.value },
        { action: "cancelar", label: t("Destiny.Cancel"), callback: () => false },
      ],
      rejectClose: false,
    }) ?? false;
  } catch { return false; }
}

/** Candidatos ao alvo secundário, conforme o `pool` declarado na Destiny. */
function poolDe(destino, { origemToken, resultado, escolhidos, adaptador }) {
  const sec = destino.secondary ?? {};
  switch (sec.pool) {
    case "primary":
      // "Choose one Anointed ally under your Blessing": quem já está na ação
      // principal. "Ally" exclui você, a menos que o dado diga o contrário.
      return escolhidos.filter((c) => c.actor && (c.isSelf ? sec.allowSelf === true
        : adaptador.isAlly(origemToken?.actor ?? c.actor, c.actor)));
    case "blocked-allies":
      return (resultado?.candidatos ?? []).filter((c) =>
        c.blocked && ["not-applicable", "immune"].includes(c.status));
    case "allies-in-range":
    default: {
      if (!origemToken) return [];
      const r = resolverAlvos(origemToken, {
        rangeType: "ranged", rangeFeet: resultado?.alcance ?? 30,
        allyOnly: true, allowSelf: sec.allowSelf === true,
      }, { adapter: adaptador });
      return r.candidatos.filter((c) => c.status !== "out-of-range");
    }
  }
}

/** Escolhe o alvo secundário. Devolve o candidato, null (nenhum serve) ou false (cancelou). */
export async function escolherSecundario(destino, ctx, { anterior = null } = {}) {
  const pool = poolDe(destino, ctx);
  if (!pool.length) {
    ui.notifications?.warn(t("Destiny.NoSecondary", { destino: rotulo(destino.label, destino.id) }));
    return null;
  }
  const ordem = anterior ? [...pool].sort((a) => (a.actorUuid === anterior ? -1 : 0)) : pool;
  const v = await perguntar(rotulo(destino.secondary?.label, t("Destiny.PickAlly")),
    ordem.map((c) => ({ value: c.actorUuid, label: c.name })));
  if (v === false) return false;
  return pool.find((c) => c.actorUuid === v) ?? null;
}

/**
 * Antes de resolver: qual Destiny (ou nenhuma), e o alvo secundário dela.
 * @returns {Promise<object|null|false>} `{id, def, secundario}`; null = sem Destiny; false = cancelou
 */
export async function escolher(spec, ctx) {
  const lista = disponiveis(spec, ctx.origem, ctx.adaptador);
  if (!lista.length) return null;
  const v = await perguntar(t("Destiny.Pick"),
    lista.map((d) => ({ value: d.id, label: rotulo(d.label, d.id) })),
    { nenhum: t("Destiny.None") });
  if (v === false) return false;
  if (!v) return null;
  const def = lista.find((d) => d.id === v);
  let secundario = null;
  if (def.secondary) {
    secundario = await escolherSecundario(def, ctx);
    if (secundario === false) return false;
  }
  return { id: def.id, def, secundario };
}

/**
 * Executa os passos da Destiny. Chamado ao Pronunciar e a cada Sustentar.
 * @param {object} ctx { origem, origemToken, adaptador, primarios: Actor[], secundario: Actor|null,
 *                      spec, instancia, sustentando }
 */
export async function executar(destino, ctx) {
  const { origem, adaptador, primarios = [], secundario = null, spec, instancia = null } = ctx;
  const nome = rotulo(destino.def.label, destino.id);
  for (const passo of destino.def.steps ?? []) {
    try {
      if (passo.do === "apply") {
        const para = passo.to === "secondary" ? (secundario ? [secundario] : [])
          : passo.to === "origin" ? [origem] : primarios;
        if (!para.length) continue;
        await adaptador.applyEffect(passo.uuid, para, {
          origem, valor: passo.value ?? null,
          instancia: passo.follow && instancia ? { ...instancia, papel: "destino" } : null,
        });
      } else if (passo.do === "join") {
        if (!secundario || !spec?.effectUuid) continue;
        await adaptador.applyEffect(spec.effectUuid, [secundario], {
          origem, porOrigem: true,
          instancia: instancia ? { ...instancia, papel: "secundario" } : null,
        });
      } else if (passo.do === "strike") {
        const alvo = primarios[0] ?? null;
        if (!alvo) continue;
        const msg = await adaptador.openStrike(origem, alvo, { weapon: passo.weapon, titulo: nome });
        if (msg && passo.outcomes) {
          await adaptador.applyByDegree(origem, { id: destino.id, label: destino.def.label, outcomes: passo.outcomes },
            [{ actor: alvo }], msg);
        }
      } else if (passo.do === "note") {
        const texto = rotulo(passo.text, passo.text)
          .replace("{ally}", secundario?.name ?? "—")
          .replace("{target}", primarios[0]?.name ?? "—");
        await ChatMessage.create({
          speaker: ChatMessage.getSpeaker({ actor: origem }),
          flavor: `<strong>${esc(nome)}</strong>`,
          content: `<p class="trovador-assistant-nota">${texto}</p>`,
        });
      } else {
        log.warn(`Destiny ${destino.id}: passo "${passo.do}" desconhecido`);
      }
    } catch (err) {
      log.error(`Destiny ${destino.id}, passo ${passo.do}:`, err?.message ?? err);
    }
  }
  log.info(`Destiny ${destino.id} executada${ctx.sustentando ? " (Sustentar)" : ""}`);
}
