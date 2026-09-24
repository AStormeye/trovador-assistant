/**
 * Adaptador do Pathfinder 2e.
 *
 * FASE 1: inerte. Só se identifica e registra o diagnóstico de ambiente.
 * O que cada fase acrescenta está marcado com TODO(FASE n).
 */

import { SystemAdapter } from "../../core/SystemAdapter.js";
import { log, setting, SETTINGS } from "../../core/constants.js";
import { medir, temLinhaDeEfeito } from "./distance.js";
import { membros, tokensDe, universo, ehAliado, ehDisposto, reachDesarmado } from "./party.js";

export class PF2eAdapter extends SystemAdapter {
  static get systemId() { return "pf2e"; }

  activate() {
    log.info(`PF2e ${game.system.version} sobre Foundry ${game.version}`);
    this.#avisarSettingsDoSistema();
    // TODO(FASE 4): registerReactionWatchers — Shield Block.
    // TODO(FASE 5): injectSheetUI / injectChatButtons.
  }

  /**
   * As duas settings do sistema das quais este módulo depende. Medidas na
   * FASE 0; se alguém desligar, o comportamento fica errado de um jeito difícil
   * de diagnosticar — então avisamos alto.
   */
  #avisarSettingsDoSistema() {
    const remove = game.pf2e?.settings?.automation?.removeEffects;
    const iwr = game.pf2e?.settings?.iwr;
    if (remove !== true) {
      log.warn("pf2e.automation.removeExpiredEffects está DESLIGADA — efeitos vencidos vão ficar pendurados nos atores");
    }
    if (iwr !== true) {
      log.warn("pf2e.automation.iwr está DESLIGADA — o sistema não vai bloquear aplicações por imunidade");
    }
    if (CONFIG.time.roundTime !== 6) {
      log.warn(`CONFIG.time.roundTime = ${CONFIG.time.roundTime} (esperado 6) — rodadas não vão avançar o relógio`);
    }
  }

  /**
   * CORREÇÃO DE A17 (confirmada na FASE 0).
   *
   * O PF2e só expira efeitos por tempo quando NÃO há encontro ativo e iniciado:
   *
   *   Hooks.on("updateWorldTime", async (_total, diff) => {
   *     if (!game.combat?.started) game.pf2e.effectTracker.refresh({ resetItemData: true });
   *
   * Em combate, quem expira é a mudança de turno. Então adiantar 10 minutos ou
   * 1 hora no relógio durante um encontro não encerra nada — que é exatamente o
   * caso do Treat Wounds resolvido entre rodadas.
   *
   * A guarda `|dt| <= roundTime` NÃO é opcional: o sistema pula o refresh em
   * combate de propósito, porque na fronteira exata (`remaining === 0`) a
   * expiração depende da iniciativa do combatente do turno. Um avanço de rodada
   * cai nessa fronteira e não deve ser tocado; saltos de minutos ou horas estão
   * muito além dela.
   *
   * Ligado ao TimeService na FASE 2: é o primeiro gancho chamado a cada
   * mudança de worldTime, e só no GM eleito.
   */
  async onWorldTimeChange(_worldTime, dt) {
    if (!setting(SETTINGS.REFRESH_EFFECTS_DURING_COMBAT, true)) return;
    if (!game.combat?.started) return;                   // o sistema já cuidou
    if (Math.abs(dt) <= CONFIG.time.roundTime) return;   // avanço de rodada: não tocar
    log.debug(`A17: refresh forçado do effectTracker (dt=${dt}, combate iniciado)`);
    await game.pf2e?.effectTracker?.refresh({ resetItemData: true });
  }

  /**
   * Calendário NÃO é assunto de sistema — um mundo 5e pode rodar o mesmo fork.
   * A cascata (EionDayNight → Seasons & Stars → Simple Calendar → nativo) vive
   * em `core/calendars.js`. Este método fica como ponto de extensão, caso algum
   * sistema queira uma data própria; o PF2e não quer.
   */

  // --- alvos (FASE 3) -------------------------------------------------------

  getUniverse(origemToken) { return universo(origemToken); }
  getPartyMembers() { return membros(); }
  getTokensFor(ator) { return tokensDe(ator); }
  getUnarmedReach(token) { return reachDesarmado(token); }
  isAlly(origemAtor, alvoAtor) { return ehAliado(origemAtor, alvoAtor); }
  isWilling(origemAtor, alvoAtor) { return ehDisposto(origemAtor, alvoAtor); }
  hasLineOfEffect(origemToken, alvoToken) { return temLinhaDeEfeito(origemToken, alvoToken); }

  /** Delega ao helper do sistema; ver o comentário em distance.js. */
  measureDistance(origemToken, alvoToken, opcoes = {}) {
    return medir(origemToken, alvoToken, opcoes);
  }

  /** Roll options do ator, usadas para resolver os `when` do catálogo. */
  getRollOptions(ator, item = null) {
    try {
      const doAtor = ator?.getRollOptions?.() ?? [];
      const doItem = item?.getRollOptions?.("item") ?? [];
      return [...doAtor, ...doItem];
    } catch { return []; }
  }

  /** @returns {"untrained"|"trained"|"expert"|"master"|"legendary"} */
  getProficiencyRank(ator, estatistica) {
    const ranks = ["untrained", "trained", "expert", "master", "legendary"];
    try {
      const r = ator?.getStatistic?.(estatistica)?.rank
             ?? ator?.skills?.[estatistica]?.rank ?? 0;
      return ranks[r] ?? "untrained";
    } catch { return "untrained"; }
  }

  // TODO(FASE 4): applyEffect, findCooldownEffect, isImmuneTo, checkApplicability,
  //               registerReactionWatchers
  // TODO(FASE 5): matchAction, rollCheck, applyHealing, injectSheetUI
}
