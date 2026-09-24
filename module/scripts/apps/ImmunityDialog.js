/**
 * "De qual curandeiro?" — o pop-up de remoção de imunidade.
 *
 * Pedido do Will: com a imunidade agrupada num efeito só, remover à mão precisa
 * perguntar DE QUEM. Clicar com o botão direito no ícone do painel de efeitos,
 * ou no botão do assistente, abre esta janela com um curandeiro por linha e o
 * relógio de cada um.
 *
 * Por que não remover tudo e pronto: a imunidade da Medicina de Batalha é por
 * curandeiro, então apagar o efeito inteiro devolveria a todos os outros uma
 * ação que a regra não devolveu. O pop-up existe para a correção ser cirúrgica.
 */

import { t, rotulo } from "../core/constants.js";
import { TimeService } from "../core/TimeService.js";
import { CooldownRegistry } from "../core/CooldownRegistry.js";

const esc = (v) => foundry.utils.escapeHTML(String(v ?? ""));

function linha(entrada) {
  const falta = entrada.endsAt != null
    ? TimeService.formatDuration(Math.max(0, entrada.endsAt - TimeService.now()))
    : "—";
  const ate = entrada.endsAt != null ? TimeService.format(entrada.endsAt) : "—";
  return `<label class="ta-linha-origem">` +
    `<input type="checkbox" name="origem" value="${esc(entrada.origem)}">` +
    `<span class="ta-origem-nome">${esc(entrada.nome)}</span>` +
    `<span class="ta-motivo">${t("Immunity.Until", { ate: esc(ate), falta: esc(falta) })}</span>` +
    `</label>`;
}

/**
 * @param {Actor} portador quem carrega a imunidade
 * @param {object} definicao definição de cooldown (já com overrides aplicados)
 * @param {object[]} entradas [{origem, nome, endsAt}]
 * @param {object} contexto {adaptador}
 * @returns {Promise<string[]|null>} uuids removidos, ou null se cancelado
 */
export async function escolherOrigens(portador, definicao, entradas, { adaptador } = {}) {
  const DialogV2 = foundry.applications?.api?.DialogV2;
  if (!DialogV2 || !entradas?.length) return null;

  const conteudo = [
    `<div class="trovador-assistant ta-imunidade">`,
    `<p class="ta-titulo">${esc(rotulo(definicao.label, definicao.id))}</p>`,
    `<p class="ta-motivo">${t("Immunity.Hint", { alvo: esc(portador.name) })}</p>`,
    `<div class="ta-origens">${entradas.map(linha).join("")}</div>`,
    `</div>`,
  ].join("");

  const marcados = await DialogV2.wait({
    window: { title: t("Immunity.Title"), icon: "fa-solid fa-hand-sparkles" },
    position: { width: 420 },
    content: conteudo,
    buttons: [
      {
        action: "selecionados",
        label: t("Immunity.RemoveSelected"),
        icon: "fa-solid fa-eraser",
        default: true,
        callback: (_ev, botao, dialogo) => {
          // O terceiro argumento do DialogV2 já foi a instância e já foi o
          // <dialog>; aceitar as duas formas evita depender da versão.
          const raiz = (typeof dialogo?.querySelector === "function" ? dialogo : null)
                    ?? dialogo?.element ?? botao?.form ?? document;
          return [...raiz.querySelectorAll("input[name='origem']:checked")].map((i) => i.value);
        },
      },
      {
        action: "todos",
        label: t("Immunity.RemoveAll"),
        icon: "fa-solid fa-trash",
        callback: () => entradas.map((e) => e.origem),
      },
      { action: "cancelar", label: t("Immunity.Cancel"), callback: () => null },
    ],
    rejectClose: false,
  });

  // Confirmar sem marcar ninguém NÃO pode virar "remover todos" — era
  // exatamente o que acontecia quando a exclusão escapava por outro caminho.
  if (!Array.isArray(marcados) || !marcados.length) {
    if (Array.isArray(marcados)) ui.notifications?.info(t("Immunity.NoneChecked"));
    return null;
  }

  await CooldownRegistry.limpar(definicao.id, {
    origem: null,
    alvo: portador,
    adaptador,
    origens: marcados,
  });

  const nomes = entradas.filter((e) => marcados.includes(e.origem)).map((e) => e.nome);
  ui.notifications?.info(t("Immunity.Removed", { nomes: nomes.join(", "), alvo: portador.name }));
  return marcados;
}

/**
 * Ponte para o painel de efeitos do PF2e: recebe o efeito clicado e, se ele for
 * um grupo do módulo, abre a janela. Devolve true quando tratou o clique.
 */
export async function abrirPorEfeito(efeito, adaptador) {
  const grupo = adaptador?.groupOf?.(efeito);
  if (!grupo?.entradas?.length) return false;
  const definicao = CooldownRegistry.definicao(grupo.definicao);
  if (!definicao) return false;
  await escolherOrigens(efeito.parent, { id: grupo.definicao, ...definicao }, grupo.entradas, { adaptador });
  return true;
}
