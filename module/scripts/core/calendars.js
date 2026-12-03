/**
 * Calendários. Camada de APRESENTAÇÃO, nada mais.
 *
 * Por que isto vive no núcleo e não num adaptador: calendário não é assunto de
 * sistema. Um mundo PF2e e um mundo D&D 5e podem rodar o mesmo Seasons & Stars.
 * O que é assunto de sistema — expirar efeitos — está no adaptador.
 *
 * O relógio canônico é SEMPRE `game.time.worldTime` (decisão D3). Nenhum
 * calendário é fonte de verdade; eles só sabem escrever a data por extenso.
 *
 * Medido na FASE 0 (A15/A16) no mundo do Will:
 *   - o fork EionDayNight ESCREVE em core.time, então ouvir `updateWorldTime`
 *     já cobre qualquer calendário;
 *   - o calendário NATIVO daquele mundo é "Simplified Gregorian" e escreveria
 *     `0118-06-12` no lugar da data de Eion. Por isso o fallback nativo é o
 *     ÚLTIMO da cascata, não o primeiro.
 */

import { log } from "./constants.js";

/** Cascata de provedores, em ordem de prioridade. O primeiro que responder vence. */
const PROVEDORES = [
  {
    id: "eion-day-night",
    // O fork expoe DOIS globais: `EionDayNight` (API de timelines/luas, SEM
    // calendario) e `PhilsDayNightCycle`/`dayNightCycle` (a UI do relogio, COM
    // `.calendar`). So o segundo sabe escrever a data. O calendario tem
    // getDate(worldTime) -> {year,month,day,monthName,...} e
    // formatDate(date) -> "12. Nestbarda 120".
    detect: () => {
      const g = globalThis.PhilsDayNightCycle ?? globalThis.dayNightCycle;
      return g?.calendar ? g : null;
    },
    format: (api, worldTime) => {
      const cal = api.calendar;
      return cal?.formatDate?.(cal.getDate(Number(worldTime) || 0));
    },
  },
  {
    id: "seasons-and-stars",
    detect: () => game.seasonsStars?.api,
    format: (api, worldTime) => api.formatDate?.(api.worldTimeToDate?.(worldTime)),
  },
  {
    id: "simple-calendar",
    detect: () => globalThis.SimpleCalendar?.api,
    format: (api, worldTime) => api.formatTimestamp?.(worldTime)?.date,
  },
];

/** @returns {string|null} id do calendário ativo, ou null se só há o nativo. */
export function calendarioAtivo() {
  for (const p of PROVEDORES) {
    try { if (p.detect()) return p.id; } catch { /* provedor quebrado: segue */ }
  }
  return null;
}

/**
 * Formata um instante em data in-world.
 * @param {number} worldTime
 * @param {string|null} [preferido] resultado já produzido pelo adaptador, se houver
 */
export function formatar(worldTime, preferido = null) {
  if (preferido) return preferido;

  for (const p of PROVEDORES) {
    try {
      const api = p.detect();
      if (!api) continue;
      const texto = p.format(api, worldTime);
      if (texto) return String(texto);
    } catch (err) {
      log.debug(`calendário ${p.id} falhou ao formatar:`, err?.message);
    }
  }

  // Último recurso. Só está certo quando NENHUM módulo de calendário responde:
  // num mundo com calendário próprio, isto mostraria a data errada.
  try { return game.time.calendar.format(worldTime); }
  catch { return String(worldTime); }
}

/** Diagnóstico: o que está instalado e quem venceu a cascata. */
export function inspecionar() {
  return {
    ativo: calendarioAtivo(),
    nativo: (() => { try { return game.time.calendar?.name ?? null; } catch { return null; } })(),
    detectados: PROVEDORES.filter((p) => { try { return !!p.detect(); } catch { return false; } })
                          .map((p) => p.id),
  };
}
