/**
 * Comida e inanição (PF2e) — a parte da Rotina de Fim de Dia que lê o
 * inventário, gasta ração e marca quem não comeu.
 *
 * Regra (AoN, Starvation and Thirst): quem não come fica *fatigued* até comer;
 * depois de (mod. Con + 1) dias sem comer, 1 de dano/dia que não cura até
 * comer. Nesta fatia (1.7.0-b) ficam o fatigued (efeito DEDICADO "Faminto") e o
 * contador `dias_sem_comer`; o DANO entra na 1.7.0-d.
 *
 * Decisão do Will: efeito DEDICADO — remover a fome não pode apagar fadiga de
 * outra fonte. Por isso "Faminto" é um Effect próprio que CONCEDE a condição
 * fatigued (GrantItem): apagar o efeito remove só a fadiga que ele trouxe.
 *
 * TESTE DE MESA PENDENTE: a forma do Effect e o GrantItem da condição dependem
 * do runtime do pf2e (8.6.1); o código degrada em silêncio se o sistema mudar a
 * casa (aplica o marcador sem a condição, em vez de quebrar).
 */

import { FLAG_SCOPE, SETTINGS, log, setting, t } from "../../core/constants.js";

const SLUG_FAMINTO = "trovador-faminto";
/** Tipos físicos onde um "alimento" pode estar. Ração é consumível. */
const TIPOS_FISICOS = ["consumable", "equipment", "backpack", "treasure"];

function flag(ator, chave, padrao = 0) {
  return Number(ator?.getFlag?.(FLAG_SCOPE, chave) ?? padrao) || padrao;
}

/** Regras do que conta como comida: Rations + a lista configurável. */
function regrasDeAlimento() {
  const extra = setting(SETTINGS.FOOD_EXTRA, []) ?? [];
  const norm = (Array.isArray(extra) ? extra : []).map((e) =>
    typeof e === "string"
      ? { tipo: "nome", valor: e.toLowerCase(), dias: 1 }
      : { tipo: e?.tipo ?? "slug", valor: String(e?.valor ?? "").toLowerCase(), dias: Number(e?.dias) || 1 });
  return [{ tipo: "slug", valor: "rations", dias: 1 }, ...norm.filter((r) => r.valor)];
}

function casa(item, regra) {
  if (regra.tipo === "slug") return (item.slug ?? item.system?.slug ?? "").toLowerCase() === regra.valor;
  if (regra.tipo === "nome") return (item.name ?? "").toLowerCase().includes(regra.valor);
  if (regra.tipo === "trait") {
    return (item.system?.traits?.value ?? []).map((x) => String(x).toLowerCase()).includes(regra.valor)
        || item.traits?.has?.(regra.valor) === true;
  }
  return false;
}

/** Alimentos no inventário do ator, com quantidade e "dias que sacia". */
export function alimentosDe(ator) {
  const regras = regrasDeAlimento();
  const itens = TIPOS_FISICOS.flatMap((t) => ator?.itemTypes?.[t] ?? []);
  const saida = [];
  for (const item of itens) {
    const qtd = Number(item.system?.quantity ?? item.quantity ?? 0);
    if (qtd <= 0) continue;
    const r = regras.find((reg) => casa(item, reg));
    if (r) saida.push({ id: item.id, nome: item.name, quantidade: qtd, dias: r.dias ?? 1 });
  }
  return saida;
}

export function estadoDeComida(ator) {
  return {
    diasSemComer: flag(ator, "dias_sem_comer", 0),
    danoFome: flag(ator, "dano_fome", 0),
    faminto: !!famintoEfeito(ator),
  };
}

function famintoEfeito(ator) {
  return (ator?.itemTypes?.effect ?? []).find((e) => (e.slug ?? e.system?.slug) === SLUG_FAMINTO) ?? null;
}

/** Consome 1 unidade do item; marca o ator como alimentado hoje. */
export async function consumir(ator, item) {
  if (!ator || !item) return false;
  const qtd = Number(item.system?.quantity ?? item.quantity ?? 0);
  if (qtd <= 0) return false;
  await item.update({ "system.quantity": Math.max(0, qtd - 1) });
  await alimentou(ator);
  log.debug(`${ator.name} comeu "${item.name}" (${qtd} -> ${Math.max(0, qtd - 1)})`);
  return true;
}

/** Permissão do Mestre: ele declara que o personagem se alimentou (= comeu). */
export async function declararAlimentado(ator) { return alimentou(ator); }

/** Comum a comer e permissão: zera contador, remove "Faminto", devolve dano de fome. */
async function alimentou(ator) {
  const dano = flag(ator, "dano_fome", 0);
  await ator.setFlag(FLAG_SCOPE, "dias_sem_comer", 0);
  if (dano > 0) {
    await ator.setFlag(FLAG_SCOPE, "dano_fome", 0);
    try {
      const token = ator.getActiveTokens?.(true, false)?.[0] ?? null;
      await ator.applyDamage?.({ damage: -dano, token }); // dano negativo cura (R5)
    } catch (e) { log.warn("não consegui devolver o dano de fome:", e?.message ?? e); }
  }
  await removerFaminto(ator);
}

/**
 * NÃO comeu: +1 dia, aplica "Faminto" (fatigued) e, após (mod. Con + 1) dias,
 * 1 de dano de inanição por dia. O dano é acumulado em `dano_fome` e devolvido
 * quando o personagem comer (modela o "não cura até comer", decisão A).
 */
export async function marcarSemComer(ator) {
  const dias = flag(ator, "dias_sem_comer", 0) + 1;
  await ator.setFlag(FLAG_SCOPE, "dias_sem_comer", dias);
  await aplicarFaminto(ator);

  // AoN (Starvation and Thirst): dano começa DEPOIS de (mod. Con + 1) dias
  // sem comer (mínimo 1 dia). 1 de dano por dia, que não cura até comer.
  const limite = Math.max(1, conMod(ator) + 1);
  if (dias > limite) await aplicarDanoFome(ator, 1);
  return dias;
}

/** Modificador de Constituição do ator (0 se indisponível). */
function conMod(ator) {
  return Number(ator?.abilities?.con?.mod ?? ator?.system?.abilities?.con?.mod ?? 0) || 0;
}

/** Aplica 1 de dano de inanição e registra em `dano_fome` (devolvido ao comer). */
async function aplicarDanoFome(ator, n) {
  await ator.setFlag(FLAG_SCOPE, "dano_fome", flag(ator, "dano_fome", 0) + n);
  try {
    const token = ator.getActiveTokens?.(true, false)?.[0] ?? null;
    await ator.applyDamage?.({ damage: n, token }); // dano real (R5: o sistema aplica)
  } catch (e) { log.warn("não consegui aplicar o dano de fome:", e?.message ?? e); }
}

async function aplicarFaminto(ator) {
  if (famintoEfeito(ator)) return;
  try { await ator.createEmbeddedDocuments("Item", [fonteFaminto()]); }
  catch (e) { log.warn("não consegui aplicar Faminto:", e?.message ?? e); }
}

async function removerFaminto(ator) {
  const e = famintoEfeito(ator);
  if (!e) return;
  try { await e.delete(); } catch (err) { log.warn("não consegui remover Faminto:", err?.message ?? err); }
}

/** Efeito dedicado "Faminto": Effect do pf2e que concede a condição fatigued. */
function fonteFaminto() {
  let uuid = null;
  try {
    const cond = game.pf2e?.ConditionManager?.getCondition?.("fatigued");
    uuid = cond?.sourceId ?? cond?.uuid ?? null;
  } catch { /* o sistema dirá; sem uuid, o efeito vira só marcador */ }
  const rules = uuid ? [{ key: "GrantItem", uuid, onDeleteActions: { grantee: "restrict" } }] : [];
  return {
    type: "effect",
    name: t("FimDeDia.FamintoNome"),
    img: "modules/trovador-assistant/assets/faminto.webp",
    system: {
      slug: SLUG_FAMINTO,
      tokenIcon: { show: true },
      duration: { value: -1, unit: "unlimited", expiry: null, sustained: false },
      description: { value: `<p>${t("FimDeDia.FamintoDesc")}</p>` },
      rules,
      level: { value: 0 },
      traits: { value: [], rarity: "common" },
    },
    flags: { [FLAG_SCOPE]: { faminto: true } },
  };
}
