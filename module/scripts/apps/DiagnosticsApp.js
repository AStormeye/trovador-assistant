/** Janela do autoteste. Botão na tela de configuração do módulo. */

import { MODULE_ID, log, t } from "../core/constants.js";
import { executar, resumo, comoTexto, OK, ATENCAO, FALHA } from "../core/Diagnostics.js";

const ICONE = { [OK]: "✅", [ATENCAO]: "⚠️", [FALHA]: "❌" };

function montarHtml(secoes) {
  const geral = resumo(secoes);
  const partes = [`<div class="trovador-assistant ta-diagnostico" data-resumo="${geral}">`];
  partes.push(`<p class="ta-titulo">${ICONE[geral]} ${t(`Diagnostics.Summary.${geral}`)}</p>`);

  for (const s of secoes) {
    partes.push(`<h3>${foundry.utils.escapeHTML(s.titulo)}</h3><table><tbody>`);
    for (const l of s.linhas) {
      const icone = l.veredito ? ICONE[l.veredito] : "";
      const dica = l.dica ? `<div class="ta-motivo">${foundry.utils.escapeHTML(l.dica)}</div>` : "";
      partes.push(
        `<tr data-veredito="${l.veredito ?? ""}">` +
        `<td><code>${foundry.utils.escapeHTML(l.label)}</code></td>` +
        `<td>${foundry.utils.escapeHTML(l.valor)}${dica}</td>` +
        `<td class="ta-veredito">${icone}</td></tr>`
      );
    }
    partes.push("</tbody></table>");
  }
  partes.push("</div>");
  return partes.join("");
}

/** Roda o autoteste e mostra a janela. Também devolve o texto, para macros. */
export async function mostrarDiagnostico() {
  const secoes = executar();
  const texto = comoTexto(secoes);
  console.log(`${MODULE_ID} | diagnóstico\n${texto}`);

  const DialogV2 = foundry.applications?.api?.DialogV2;
  if (!DialogV2) { ui.notifications?.info(t("Diagnostics.SeeConsole")); return texto; }

  await DialogV2.wait({
    window: { title: t("Diagnostics.Title"), icon: "fa-solid fa-stethoscope" },
    position: { width: 620 },
    content: montarHtml(secoes),
    buttons: [
      {
        action: "copiar",
        label: t("Diagnostics.Copy"),
        icon: "fa-solid fa-copy",
        callback: async () => {
          try {
            await game.clipboard.copyPlainText(texto);
            ui.notifications?.info(t("Diagnostics.Copied"));
          } catch (err) {
            log.warn("não consegui copiar:", err?.message);
            ui.notifications?.warn(t("Diagnostics.SeeConsole"));
          }
          return false; // não fecha a janela
        },
      },
      { action: "fechar", label: t("Diagnostics.Close"), default: true },
    ],
    rejectClose: false,
  });

  return texto;
}

/**
 * Casca para o `game.settings.registerMenu`, que espera uma CLASSE com
 * `render()`. Em vez de uma ficha de verdade, abrimos o diálogo e devolvemos.
 */
export class DiagnosticsMenu extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "trovador-assistant-diagnostics",
    window: { title: "TROVADOR-ASSISTANT.Diagnostics.Title" },
  };

  async render() {
    await mostrarDiagnostico();
    return this;
  }

  async close() { return this; }
}
