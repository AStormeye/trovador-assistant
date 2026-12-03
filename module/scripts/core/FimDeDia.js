/**
 * Rotina de Fim de Dia ("Encerrar o Dia") — orquestrador.
 *
 * Só o Mestre inicia (decisão D da spec). `encerrarDia` abre o painel; quando o
 * Mestre conclui a ceia, `concluirRotina` faz o fecho: descanso nativo do pf2e,
 * avanço do relógio para a manhã, anotações do calendário e resumo no chat.
 *
 * 1.7.0-c: descanso + avanço + anotações + resumo. (O dano de fome é 1.7.0-d; a
 * vigília & a barra de descanso, MVP-3.)
 *
 * Descanso: usa o `game.pf2e.actions.restForTheNight` NATIVO (confirmado na
 * fonte do pf2e: recupera PV/condições/magias e NÃO mexe no relógio — por isso
 * o avanço do tempo é nosso, sem risco de avanço duplo).
 */

import { log, t, setting, SETTINGS } from "./constants.js";
import { TimeService } from "./TimeService.js";
import { abrirEncerrarDia } from "../apps/EncerrarDiaPanel.js";

/** Ponto de entrada — botão do menu e API do calendário. */
export function encerrarDia(opcoes = {}) {
  if (!game.user?.isGM) {
    ui.notifications?.warn(t("FimDeDia.SoMestre"));
    return null;
  }
  log.debug("encerrarDia: abrindo painel");
  return abrirEncerrarDia(opcoes);
}

/** Fecho da rotina, chamado pelo painel ao concluir a ceia. */
export async function concluirRotina({ atores = [], resolucoes = new Map(), plano = null } = {}) {
  // Descanso: só quem recupera (quem ficou abaixo de R não recupera, decisão g).
  const descansam = plano?.descansam ? atores.filter((a) => plano.descansam.includes(a.id)) : atores;
  await descansar(descansam);

  // Avanço do tempo: pela DURAÇÃO DA NOITE (plano de vigília) ou, sem plano, até a manhã.
  let data = null;
  if (setting(SETTINGS.ADVANCE_ON_END, true)) {
    try {
      if (plano && plano.duracaoNoiteSeg > 0) { await TimeService.advance(plano.duracaoNoiteSeg); data = TimeService.format(); }
      else data = await avancarParaManha();
    } catch (e) { log.error("avanço do tempo falhou:", e?.message ?? e); }
  }

  if (setting(SETTINGS.OPEN_DAY_NOTES, true)) abrirAnotacoes();

  await resumoChat(atores, resolucoes, data, plano);
}

/** Descanso noturno pela rotina nativa do pf2e (recuperação; não avança o relógio). */
async function descansar(atores) {
  if (!atores.length) return;
  try {
    const fn = game.pf2e?.actions?.restForTheNight;
    if (typeof fn === "function") await fn({ actors: atores, skipDialog: true });
    else log.warn("restForTheNight indisponível nesta instalação do pf2e");
  } catch (e) {
    log.error("Rest for the Night falhou:", e?.message ?? e);
  }
}

/** Avança o relógio para a próxima ocorrência da hora da manhã (setting). */
async function avancarParaManha() {
  const u = TimeService.units();
  const spd = u.secondsPerDay, sph = u.secondsPerHour, spm = u.secondsPerMinute;
  const [h, m] = parseHora(setting(SETTINGS.MORNING_HOUR, "07:00"), u);
  const alvo = h * sph + m * spm;
  const doDia = (((TimeService.now() % spd) + spd) % spd);
  let delta = alvo - doDia;
  if (delta <= 0) delta += spd; // sempre a PRÓXIMA manhã
  await TimeService.advance(delta);
  return TimeService.format();
}

/** "HH:MM" -> [hora, minuto], preso às unidades do calendário em uso. */
function parseHora(str, u) {
  const [hh, mm] = String(str ?? "07:00").split(":").map((x) => parseInt(x, 10) || 0);
  const h = Math.min(Math.max(0, hh), Math.max(1, u.hoursPerDay) - 1);
  const m = Math.min(Math.max(0, mm), Math.max(1, u.minutesPerHour) - 1);
  return [h, m];
}

/** Abre o calendário na aba de anotações do dia, se o fork expõe `openDayNotes`. */
function abrirAnotacoes() {
  try {
    const api = globalThis.EionDayNight ?? globalThis.PhilsDayNightCycle ?? null;
    if (typeof api?.openDayNotes === "function") api.openDayNotes(TimeService.now());
    else log.debug("calendário sem openDayNotes (dependência do fork pendente); anotações não abertas.");
  } catch (e) {
    log.warn("não consegui abrir as anotações:", e?.message ?? e);
  }
}

/** Resumo da ceia no chat, sussurrado ao Mestre. */
async function resumoChat(atores, resolucoes, data, plano = null) {
  const esc = (v) => foundry.utils.escapeHTML(String(v ?? ""));
  const comida = atores.map((a) =>
    `<li><b>${esc(a.name)}</b>: ${t(`FimDeDia.Res.${resolucoes.get(a.id) ?? "comeu"}`)}</li>`).join("");
  const escala = (plano?.turnos ?? []).map((tu) => `${esc(tu.nome)} (${tu.ini}\u2013${tu.fim})`).join(", ");
  const semRec = (plano?.naoRecuperam ?? []).map((id) => game.actors?.get(id)?.name).filter(Boolean).map(esc).join(", ");
  const corpo = [
    `<div class="trovador-assistant ta-fim-resumo"><h3>${t("FimDeDia.ResumoTitulo")}</h3>`,
    `<ul>${comida}</ul>`,
    escala ? `<p><i class="fa-solid fa-eye"></i> ${t("FimDeDia.ResumoVigilia", { escala })}</p>` : "",
    semRec ? `<p class="ta-aviso"><i class="fa-solid fa-bed"></i> ${t("FimDeDia.ResumoSemRecuperacao", { quem: semRec })}</p>` : "",
    data ? `<p><i class="fa-solid fa-sun"></i> ${t("FimDeDia.ResumoManha", { data: esc(data) })}</p>` : "",
    `</div>`,
  ].join("");
  try {
    await ChatMessage.create({ content: corpo, whisper: ChatMessage.getWhisperRecipients("GM").map((u) => u.id) });
  } catch (e) { log.warn("não consegui postar o resumo no chat:", e?.message ?? e); }
}
