/**
 * Efeitos que pertencem a QUEM OS PÔS — FASE 9 (Hieromancer).
 *
 * O Hieromancer trouxe uma forma que o catálogo ainda não tinha: o estado do
 * alvo depende de quem age. "Anointed" é ungido POR VOCÊ; "imune à SUA
 * Blessing"; "previous anointings YOU made end". Tudo isso se lê no mesmo
 * lugar, `system.context.origin.actor` do efeito, que é o campo que o próprio
 * Pathfinder usa para decidir de quem é o turno em que o efeito vence (ver
 * research/11_hieromancer.md §2).
 *
 * E a outra metade: a imunidade que nasce quando um efeito ACABA. O sistema
 * apaga o efeito vencido (`removeExpiredEffects`) — ou não, se o Mestre
 * desligou. Este arquivo ouve os dois caminhos e avisa o núcleo, que decide o
 * que nasce a partir do dado (`anchor: "effect-end"`).
 */

import { FLAG_SCOPE, log } from "../../core/constants.js";

const slugDe = (e) => e?.system?.slug ?? e?.slug ?? null;
const origemDe = (e) => e?.system?.context?.origin?.actor ?? null;

/** O alvo tem um efeito com este slug, vivo, posto por esta origem? */
export function temEfeitoDaOrigem(alvo, slug, origem) {
  if (!alvo || !slug) return false;
  const alvoSlug = slug.startsWith("effect-") ? slug : `effect-${slug}`;
  return (alvo.itemTypes?.effect ?? []).some((e) =>
    (slugDe(e) === slug || slugDe(e) === alvoSlug) && !e.isExpired &&
    (!origem || origemDe(e) === origem.uuid));
}

/** Mesma deidade? Compara o slug do item de deidade; sem deidade, não. */
export function mesmaDeidade(a, b) {
  const d1 = a?.deity?.slug ?? a?.itemTypes?.deity?.[0]?.slug ?? null;
  const d2 = b?.deity?.slug ?? b?.itemTypes?.deity?.[0]?.slug ?? null;
  return !!d1 && d1 === d2;
}

/** O ator tem o trait? Inclui os traits que efeitos concedem (rollOptions do sistema). */
export function temTraco(ator, traco) {
  if (!ator || !traco) return false;
  if (ator.traits?.has?.(traco)) return true;
  if ((ator.system?.traits?.value ?? []).includes(traco)) return true;
  try { return ator.getRollOptions?.(["all"])?.includes(`self:trait:${traco}`) ?? false; }
  catch { return false; }
}

/** Valor da condição (0 = ausente). Condição sem valor vale 1. */
export function valorDeCondicao(ator, slug) {
  const c = ator?.conditions?.bySlug?.(slug)?.[0]
         ?? (ator?.itemTypes?.condition ?? []).find((x) => x.slug === slug);
  if (!c) return 0;
  return c.value ?? c.system?.value?.value ?? 1;
}

/** Todos os atores que podem estar carregando um efeito: mundo + tokens não vinculados da cena. */
export function atoresAlcancaveis() {
  const lista = new Set(game.actors?.contents ?? []);
  for (const tk of canvas?.tokens?.placeables ?? []) if (tk.actor) lista.add(tk.actor);
  return [...lista];
}

/**
 * "When you anoint new allies, any previous anointings you made end."
 * Remove este efeito (por `sourceId`), desta origem, de todo mundo, exceto de
 * quem está na lista `manter`. Roda no GM eleito.
 */
export async function removerDaOrigem(uuidDoEfeito, origem, { manter = [] } = {}) {
  if (!uuidDoEfeito || !origem) return 0;
  const preservar = new Set(manter.map((a) => a?.uuid).filter(Boolean));
  let n = 0;
  for (const ator of atoresAlcancaveis()) {
    if (preservar.has(ator.uuid)) continue;
    const ids = (ator.itemTypes?.effect ?? [])
      .filter((e) => e.sourceId === uuidDoEfeito && origemDe(e) === origem.uuid)
      .map((e) => e.id);
    if (!ids.length) continue;
    await ator.deleteEmbeddedDocuments("Item", ids);
    n += ids.length;
  }
  if (n) log.info(`${n} efeito(s) anteriores de ${origem.name} removidos (exclusivo por origem)`);
  return n;
}

/**
 * Vigia de FIM de efeito. `vigiados()` devolve o conjunto de `sourceId` que
 * interessam (vem do dado); `aoAcabar({portador, origem, sourceId, efeito})`
 * é chamado uma vez por efeito. Só o GM eleito ouve (D7/R7).
 */
export function registrarFimDeEfeito(vigiados, aoAcabar) {
  const souEleito = () => game.users?.activeGM?.isSelf ?? game.user?.isGM;
  const MARCA = `flags.${FLAG_SCOPE}.fimProcessado`;

  const processar = async (efeito, apagado) => {
    try {
      if (!souEleito()) return;
      if (efeito?.type !== "effect") return;
      const fonte = efeito.sourceId ?? efeito._stats?.compendiumSource ?? null;
      if (!fonte || !vigiados().has(fonte)) return;
      if (foundry.utils.getProperty(efeito, MARCA)) return;
      const portador = efeito.actor ?? efeito.parent ?? null;
      const origemUuid = origemDe(efeito);
      const origem = origemUuid ? await fromUuid(origemUuid).catch(() => null) : null;
      if (!portador) return;
      // Sem apagar (setting do sistema desligada): marca para não repetir.
      if (!apagado) await efeito.update({ [MARCA]: true });
      await aoAcabar({ portador, origem, sourceId: fonte, efeito });
    } catch (err) {
      log.error("fim de efeito:", err?.message ?? err);
    }
  };

  Hooks.on("deleteItem", (item) => { processar(item, true); });

  // Caminho do efeito vencido que NÃO é apagado.
  const varrer = () => {
    if (!souEleito()) return;
    const quero = vigiados();
    if (!quero.size) return;
    for (const ator of atoresAlcancaveis()) {
      for (const e of ator.itemTypes?.effect ?? []) {
        if (e.isExpired && quero.has(e.sourceId)) processar(e, false);
      }
    }
  };
  Hooks.on("updateWorldTime", () => setTimeout(varrer, 250));
  Hooks.on("updateCombat", () => setTimeout(varrer, 250));
  log.debug("vigia de fim de efeito armado");
}
