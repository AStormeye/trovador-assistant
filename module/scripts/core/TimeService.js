/**
 * Fachada de tempo. NÃO é um motor de duração (decisão D4).
 *
 * O sistema já expira efeitos a partir de `game.time.worldTime`; reimplementar
 * isso seria construir um relógio paralelo que dessincroniza. O que falta, e é
 * o que esta camada entrega:
 *   - unidades lidas do calendário, nunca 3600 fixo;
 *   - avanço de tempo roteado para o GM quando quem pede é jogador;
 *   - UM listener de `updateWorldTime`, idempotente e num único cliente;
 *   - o gancho que permite ao adaptador corrigir A17.
 *
 * REGRA DE OURO: estado absoluto, nunca delta acumulado. Um cliente que
 * reconecta perde hooks; `worldTime` absoluto não. Quem precisa saber se algo
 * venceu compara `worldTime >= endsAt` — e assim avanço e retrocesso do relógio
 * são o mesmo código.
 */

import { FLAG_SCOPE, log, SETTINGS, setting } from "./constants.js";
import { formatar as formatarCalendario, inspecionar } from "./calendars.js";
import { SocketBridge, souOGmEleito } from "./SocketBridge.js";

/** Unidades de fallback, só usadas se o calendário não responder. */
const FALLBACK = { secondsPerMinute: 60, minutesPerHour: 60, hoursPerDay: 24 };

const assinantes = new Set();
let adaptador = null;
let hookId = null;
/** Marca d'água para efeitos irreversíveis: só disparam com o tempo avançando. */
let ultimoProcessado = null;

export const TimeService = {
  /** @returns {number} instante atual, em segundos de mundo. */
  now() {
    return game.time.worldTime;
  },

  /**
   * Unidades do calendário em uso. Um calendário de fantasia pode ter 20 h por
   * dia ou 100 min por hora — por isso nada de constante mágica no código.
   */
  units() {
    const d = (() => { try { return game.time.calendar?.days ?? {}; } catch { return {}; } })();
    const secondsPerMinute = d.secondsPerMinute ?? FALLBACK.secondsPerMinute;
    const minutesPerHour = d.minutesPerHour ?? FALLBACK.minutesPerHour;
    const hoursPerDay = d.hoursPerDay ?? FALLBACK.hoursPerDay;
    const secondsPerHour = minutesPerHour * secondsPerMinute;
    return {
      secondsPerMinute, minutesPerHour, hoursPerDay,
      secondsPerHour,
      secondsPerDay: hoursPerDay * secondsPerHour,
      /** segundos de uma rodada de combate; o PF2e define 6 no init */
      secondsPerRound: CONFIG.time?.roundTime ?? 6,
      completo: Object.keys(d).length > 0,
    };
  },

  /** Conveniências para o catálogo, que fala em minutos e horas. */
  minutos(n) { return n * this.units().secondsPerMinute; },
  horas(n) { return n * this.units().secondsPerHour; },

  /**
   * Avança o relógio. `game.time.advance` escreve na world setting `core.time`,
   * então só GM consegue — para jogador, vai pelo socket.
   * @param {number} segundos pode ser negativo
   */
  async advance(segundos, opcoes = {}) {
    const options = { ...opcoes, [FLAG_SCOPE]: { interno: true, ...(opcoes[FLAG_SCOPE] ?? {}) } };
    if (game.user.isGM) return game.time.advance(segundos, options);
    return SocketBridge.executeAsGM("time.advance", { segundos, options });
  },

  /** Data in-world. O adaptador tem prioridade; senão, a cascata de calendários. */
  format(worldTime = this.now()) {
    let doAdaptador = null;
    try { doAdaptador = adaptador?.formatWorldTime?.(worldTime) ?? null; } catch { /* ignora */ }
    return formatarCalendario(worldTime, doAdaptador);
  },

  /** "faltam 43 min" — usado nos motivos de imunidade da UI (FASE 4). */
  formatDuration(segundos) {
    const u = this.units();
    const s = Math.max(0, Math.round(segundos));
    if (s < u.secondsPerMinute) return `${s}s`;
    if (s < u.secondsPerHour) return `${Math.round(s / u.secondsPerMinute)} min`;
    const horas = Math.floor(s / u.secondsPerHour);
    const min = Math.round((s % u.secondsPerHour) / u.secondsPerMinute);
    return min ? `${horas} h ${min} min` : `${horas} h`;
  },

  /**
   * Assina mudanças de tempo. O callback roda SÓ no GM eleito, porque tudo que
   * assina aqui escreve no banco.
   * @returns {() => void} função para cancelar a assinatura
   */
  subscribe(fn) {
    assinantes.add(fn);
    return () => assinantes.delete(fn);
  },

  /** Diagnóstico (§6.1 da arquitetura). */
  inspect() {
    return {
      worldTime: this.now(),
      unidades: this.units(),
      calendarios: inspecionar(),
      data: this.format(),
      assinantes: assinantes.size,
      gmEleito: game.users?.activeGM?.name ?? null,
      souGm: souOGmEleito(),
    };
  },

  /** Chamado no `ready`. Instala o ÚNICO listener de tempo do módulo. */
  init(adaptadorAtivo) {
    adaptador = adaptadorAtivo ?? null;
    ultimoProcessado = this.now();

    SocketBridge.register("time.advance", ({ segundos, options }) =>
      game.time.advance(segundos, options));

    if (hookId !== null) Hooks.off("updateWorldTime", hookId);
    hookId = Hooks.on("updateWorldTime", (worldTime, dt, options, userId) =>
      aoMudarTempo(worldTime, dt, options, userId));

    log.info(`TimeService pronto — ${this.format()}`);
    return this;
  },
};

async function aoMudarTempo(worldTime, dt, options, userId) {
  // Um só cliente escreve. `game.user.isGM` é verdadeiro em vários clientes ao
  // mesmo tempo e produziria escritas duplicadas.
  if (!souOGmEleito()) return;

  const avancando = dt > 0;
  const retrocedendo = worldTime < (ultimoProcessado ?? worldTime);
  ultimoProcessado = worldTime;

  log.debug(`tempo: ${worldTime} (dt=${dt}) por ${game.users.get(userId)?.name ?? userId}`,
            options?.[FLAG_SCOPE]?.interno ? "[interno]" : "");

  // 1. O adaptador primeiro: é ele quem sabe expirar efeitos do sistema.
  //    (correção de A17 no PF2e)
  try { await adaptador?.onWorldTimeChange?.(worldTime, dt); }
  catch (err) { log.error("adaptador falhou no onWorldTimeChange:", err); }

  // 2. Assinantes do módulo. Recebem o estado absoluto e as duas dicas de
  //    direção: quem faz coisa irreversível (chat, consumo) só age avançando.
  for (const fn of assinantes) {
    try { await fn({ worldTime, dt, avancando, retrocedendo, options }); }
    catch (err) { log.error("assinante de tempo falhou:", err); }
  }
}

/** Só para testes: desmonta o listener. */
export function _desmontarTimeService() {
  if (hookId !== null) Hooks.off("updateWorldTime", hookId);
  hookId = null;
  assinantes.clear();
}
