/**
 * Shield Block → recarga do cantrip. Pedido 4 do Will.
 *
 * A regra, e o detalhe que quase toda automação erra:
 *
 *   "After you use Shield Block, the spell ends and you can't cast it again
 *    for 10 minutes."
 *
 * A recarga é CONDICIONAL. Um cantrip que apenas expira no início do seu turno
 * NÃO gera recarga nenhuma. Por isso não dá para escutar a remoção do efeito —
 * ela acontece nos dois casos. O gatilho é o uso da REAÇÃO.
 *
 * ── GENÉRICO DESDE A 0.8.0 ──────────────────────────────────────────────────
 * Não é só o Escudo. O **Glass Shield** tem a mesma cláusula, palavra por
 * palavra, e são magias DIFERENTES: bloquear com um não pode recarregar o
 * outro. Então este arquivo deixou de conhecer o Escudo e passou a perguntar ao
 * catálogo quem reage a `shield-block`. Cada entrada declara:
 *
 *     "reaction": { "trigger": "shield-block", "cooldown": "<id>" }
 *     "effectUuid": "Compendium.pf2e.spell-effects.Item.<id>"
 *
 * e o motor encerra o efeito ativo e aplica a recarga DAQUELA magia.
 * Acrescentar a terceira magia com essa cláusula é acrescentar dado (R4).
 *
 * HONESTIDADE SOBRE A DETECÇÃO: o PF2e não emite um evento "Shield Block foi
 * usado". O que existe é o efeito colateral — o escudo leva dano. A detecção
 * automática abaixo é heurística e precisa ser validada em jogo. Por isso
 * existe também o disparo MANUAL, que nunca falha:
 *
 *     TrovadorAssistant.shieldBlock()            // token selecionado
 *
 * e o botão no painel. Se a heurística se mostrar ruim em mesa, o manual
 * sustenta a funcionalidade enquanto eu conserto.
 */

import { log, SETTINGS, setting, t, rotulo } from "../../core/constants.js";
import { ActionCatalog } from "../../core/ActionCatalog.js";

const GATILHO = "shield-block";

let aoBloquear = null;

/** Entradas do catálogo que reagem ao Shield Block. */
function magiasDeEscudo() {
  return ActionCatalog.ativas.filter(
    (a) => a.reaction?.trigger === GATILHO && a.effectUuid && a.reaction.cooldown);
}

/**
 * Qual magia de escudo está ativa neste ator agora.
 * @returns {{spec: object, efeitos: object[]}|null}
 */
export function escudoAtivo(ator) {
  try {
    for (const spec of magiasDeEscudo()) {
      const efeitos = (ator?.itemTypes?.effect ?? [])
        .filter((e) => e.sourceId === spec.effectUuid && !e.isExpired);
      if (efeitos.length) return { spec, efeitos };
    }
  } catch { /* ator sem itens */ }
  return null;
}

/** Compatibilidade com quem só quer saber "tem escudo mágico ativo?". */
export function temCantripShieldAtivo(ator) {
  return escudoAtivo(ator) !== null;
}

/**
 * Dispara a consequência do Shield Block.
 * @param {Actor} ator
 * @param {{manual?: boolean}} opcoes
 */
export async function dispararShieldBlock(ator, { manual = false } = {}) {
  if (!ator) return null;
  if (!setting(SETTINGS.AUTO_SHIELD_IMMUNITY, true) && !manual) return null;

  const ativo = escudoAtivo(ator);
  if (!ativo) {
    if (manual) ui.notifications?.warn(t("Shield.NoCantrip", { nome: ator.name }));
    log.debug(`shield block ignorado: ${ator.name} não está sob magia de escudo`);
    return null;
  }

  const nome = rotulo(ativo.spec.label, ativo.spec.id);
  log.info(`Shield Block de ${ator.name} com ${ativo.spec.id} (${manual ? "manual" : "detectado"})`);

  // A magia acaba junto com o bloqueio — é a primeira metade da regra.
  await ator.deleteEmbeddedDocuments("Item", ativo.efeitos.map((e) => e.id));
  const resultado = await aoBloquear?.(ator, ativo.spec);
  ui.notifications?.info(t("Shield.Applied", { nome: ator.name, magia: nome }));
  return resultado;
}

/**
 * Instala os vigias.
 * @param {(ator: Actor, spec: object) => Promise<any>} callbackRecarga
 */
export function registrarVigias(callbackRecarga) {
  aoBloquear = callbackRecarga;

  // Heurística: o escudo perdeu pontos de vida enquanto a magia estava ativa.
  Hooks.on("preUpdateActor", (ator, mudancas) => {
    try {
      const novoHp = foundry.utils.getProperty(mudancas, "system.attributes.shield.hp.value");
      if (novoHp === undefined) return;
      const antigo = foundry.utils.getProperty(ator, "system.attributes.shield.hp.value");
      if (!(Number.isFinite(antigo) && Number.isFinite(novoHp) && novoHp < antigo)) return;
      if (!escudoAtivo(ator)) return;
      // Depois do update, para o estado já estar consistente.
      setTimeout(() => dispararShieldBlock(ator).catch((e) => log.error(e)), 50);
    } catch (err) {
      log.debug("vigia de shield block falhou:", err?.message);
    }
  });

  log.debug("vigias de Shield Block instalados");
  return { GATILHO };
}

export const SHIELD = { GATILHO };
