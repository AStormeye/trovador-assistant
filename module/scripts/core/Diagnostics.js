/**
 * Autoteste do módulo. Existe porque o pedido 5 ("os minutos e os turnos têm de
 * consumir as durações") depende de uma pilha de coisas que falham em silêncio:
 * settings do sistema desligadas, calendário que não escreve no relógio,
 * encontro aberto bloqueando a expiração. Em vez de o GM descobrir isso em mesa,
 * ele aperta um botão e lê o veredito.
 *
 * SÓ LEITURA. Nada aqui altera estado.
 */

import { MODULE_ID, SETTINGS, setting, t } from "./constants.js";
import { TimeService } from "./TimeService.js";
import { SocketBridge, gmEleito } from "./SocketBridge.js";

export const OK = "ok";
export const ATENCAO = "warn";
export const FALHA = "fail";

const linha = (label, valor, veredito = null, dica = null) =>
  ({ label, valor: String(valor), veredito, dica });

/** @returns {{titulo: string, linhas: object[]}[]} */
export function executar() {
  const mod = game.modules.get(MODULE_ID);
  const api = mod?.api;
  const u = TimeService.units();
  const insp = TimeService.inspect();

  const ambiente = {
    titulo: t("Diagnostics.Section.Env"),
    linhas: [
      linha("Foundry", `${game.version} (gen ${game.release.generation})`),
      linha("sistema", `${game.system.id} ${game.system.version}`),
      linha(MODULE_ID, mod?.version ?? "?"),
      linha("adaptador", api?.adapter?.systemId ?? "—",
            api && !api.inert ? OK : FALHA,
            api?.inert ? t("Diagnostics.Hint.Inert") : null),
      linha("GM eleito", gmEleito()?.name ?? "—",
            gmEleito() ? OK : ATENCAO,
            gmEleito() ? null : t("Diagnostics.Hint.NoGM")),
      linha("socketlib", SocketBridge.disponivel ? t("Diagnostics.Registered") : (globalThis.socketlib ? t("Diagnostics.NotRegistered") : "—"),
            SocketBridge.disponivel ? OK : ATENCAO,
            SocketBridge.disponivel ? null : t("Diagnostics.Hint.Socketlib")),
    ],
  };

  // --- settings do SISTEMA das quais dependemos --------------------------
  const remove = game.pf2e?.settings?.automation?.removeEffects;
  const iwr = game.pf2e?.settings?.iwr;
  const roundTime = CONFIG.time?.roundTime;
  const sistema = {
    titulo: t("Diagnostics.Section.Settings"),
    linhas: [
      linha("pf2e.automation.removeExpiredEffects", remove,
            remove === true ? OK : FALHA,
            remove === true ? null : t("Diagnostics.Hint.RemoveExpired")),
      linha("pf2e.automation.iwr", iwr,
            iwr === true ? OK : ATENCAO,
            iwr === true ? null : t("Diagnostics.Hint.Iwr")),
      linha("CONFIG.time.roundTime", roundTime,
            roundTime === 6 ? OK : FALHA,
            roundTime === 6 ? null : t("Diagnostics.Hint.RoundTime")),
    ],
  };

  // --- tempo e calendário -------------------------------------------------
  const cal = insp.calendarios;
  const tempo = {
    titulo: t("Diagnostics.Section.Time"),
    linhas: [
      linha("worldTime", insp.worldTime),
      linha(t("Diagnostics.Date"), insp.data),
      linha(t("Diagnostics.CalendarActive"), cal.ativo ?? t("Diagnostics.NativeOnly"),
            cal.ativo ? OK : ATENCAO,
            cal.ativo ? null : t("Diagnostics.Hint.Calendar", { nativo: cal.nativo ?? "?" })),
      linha(t("Diagnostics.Units"),
            `${u.secondsPerMinute}s/min · ${u.minutesPerHour}min/h · ${u.hoursPerDay}h/dia · rodada ${u.secondsPerRound}s`,
            u.completo ? OK : ATENCAO,
            u.completo ? null : t("Diagnostics.Hint.Units")),
      linha(t("Diagnostics.Listener"), `${insp.assinantes} ${t("Diagnostics.Subscribers")}`, OK),
    ],
  };

  // --- A17: a razão de este módulo existir para o pedido 5 ----------------
  const emCombate = game.combat?.started === true;
  const correcaoLigada = setting(SETTINGS.REFRESH_EFFECTS_DURING_COMBAT, true);
  const a17 = {
    titulo: t("Diagnostics.Section.A17"),
    linhas: [
      linha(t("Diagnostics.CombatActive"), emCombate ? t("Diagnostics.Yes") : t("Diagnostics.No"),
            emCombate ? ATENCAO : OK,
            emCombate ? t("Diagnostics.Hint.CombatActive") : null),
      linha(SETTINGS.REFRESH_EFFECTS_DURING_COMBAT, correcaoLigada,
            correcaoLigada ? OK : ATENCAO,
            correcaoLigada ? null : t("Diagnostics.Hint.A17Off")),
      linha(t("Diagnostics.Verdict"),
            correcaoLigada ? t("Diagnostics.A17Covered") : t("Diagnostics.A17Exposed"),
            correcaoLigada ? OK : ATENCAO),
    ],
  };

  return [ambiente, sistema, tempo, a17];
}

/** Pior veredito encontrado, para o resumo do topo. */
export function resumo(secoes) {
  const todos = secoes.flatMap((s) => s.linhas.map((l) => l.veredito));
  if (todos.includes(FALHA)) return FALHA;
  if (todos.includes(ATENCAO)) return ATENCAO;
  return OK;
}

/** Versão texto, para colar num relatório de bug. */
export function comoTexto(secoes) {
  const linhas = [`# ${t("Diagnostics.Title")} — ${new Date().toISOString()}`, ""];
  for (const s of secoes) {
    linhas.push(`## ${s.titulo}`, "", "| item | valor | veredito |", "|---|---|---|");
    for (const l of s.linhas) {
      const v = l.veredito === OK ? "ok" : l.veredito === ATENCAO ? "atencao" : l.veredito === FALHA ? "FALHA" : "";
      linhas.push(`| ${l.label} | ${l.valor} | ${v}${l.dica ? ` — ${l.dica}` : ""} |`);
    }
    linhas.push("");
  }
  return linhas.join("\n");
}
