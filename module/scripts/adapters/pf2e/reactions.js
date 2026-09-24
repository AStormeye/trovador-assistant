/**
 * Shield Block → recarga do cantrip Shield. Pedido 4 do Will.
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
 * HONESTIDADE SOBRE A DETECÇÃO: o PF2e não emite um evento "Shield Block foi
 * usado". O que existe é o efeito colateral — o escudo leva dano. A detecção
 * automática abaixo é heurística e precisa ser validada em jogo. Por isso
 * existe também o disparo MANUAL, que nunca falha:
 *
 *     TrovadorAssistant.shieldBlock()            // token selecionado
 *     TrovadorAssistant.shieldBlock(ator)
 *
 * e o botão no painel. Se a heurística se mostrar ruim em mesa, o manual
 * sustenta a funcionalidade enquanto eu conserto.
 */

import { log, SETTINGS, setting, t } from "../../core/constants.js";

const UUID_SPELL_EFFECT_SHIELD = "Compendium.pf2e.spell-effects.Item.Jemq5UknGdMO7b73";
const ID_RECARGA = "shield-cooldown";

let aoBloquear = null;

/** O ator está sob o efeito do cantrip Shield agora? */
export function temCantripShieldAtivo(ator) {
  try {
    return ator?.itemTypes?.effect?.some(
      (e) => e.sourceId === UUID_SPELL_EFFECT_SHIELD && !e.isExpired) ?? false;
  } catch { return false; }
}

/** Remove o Spell Effect: Shield — a magia acaba junto com o bloqueio. */
async function encerrarCantrip(ator) {
  const efeitos = ator.itemTypes.effect.filter((e) => e.sourceId === UUID_SPELL_EFFECT_SHIELD);
  if (efeitos.length) await ator.deleteEmbeddedDocuments("Item", efeitos.map((e) => e.id));
}

/**
 * Dispara a consequência do Shield Block.
 * @param {Actor} ator
 * @param {{manual?: boolean}} opcoes
 */
export async function dispararShieldBlock(ator, { manual = false } = {}) {
  if (!ator) return null;
  if (!setting(SETTINGS.AUTO_SHIELD_IMMUNITY, true) && !manual) return null;

  if (!temCantripShieldAtivo(ator)) {
    if (manual) ui.notifications?.warn(t("Shield.NoCantrip", { nome: ator.name }));
    log.debug(`shield block ignorado: ${ator.name} não está sob o cantrip Shield`);
    return null;
  }

  log.info(`Shield Block de ${ator.name} (${manual ? "manual" : "detectado"}) — encerrando cantrip e aplicando recarga`);
  await encerrarCantrip(ator);
  const resultado = await aoBloquear?.(ator);
  ui.notifications?.info(t("Shield.Applied", { nome: ator.name }));
  return resultado;
}

/**
 * Instala os vigias.
 * @param {(ator: Actor) => Promise<any>} callbackRecarga  aplica o cooldown
 */
export function registrarVigias(callbackRecarga) {
  aoBloquear = callbackRecarga;

  // Heurística: o escudo perdeu pontos de vida enquanto o cantrip estava ativo.
  Hooks.on("preUpdateActor", (ator, mudancas) => {
    try {
      const novoHp = foundry.utils.getProperty(mudancas, "system.attributes.shield.hp.value");
      if (novoHp === undefined) return;
      const antigo = foundry.utils.getProperty(ator, "system.attributes.shield.hp.value");
      if (!(Number.isFinite(antigo) && Number.isFinite(novoHp) && novoHp < antigo)) return;
      if (!temCantripShieldAtivo(ator)) return;
      // Depois do update, para o estado já estar consistente.
      setTimeout(() => dispararShieldBlock(ator).catch((e) => log.error(e)), 50);
    } catch (err) {
      log.debug("vigia de shield block falhou:", err?.message);
    }
  });

  log.debug("vigias de Shield Block instalados");
  return { ID_RECARGA };
}

export const SHIELD = { UUID_SPELL_EFFECT_SHIELD, ID_RECARGA };
