/**
 * Catálogo de ações — dados, não código (decisão D6).
 *
 * Na FASE 4 ele só carrega e entrega. A validação por schema, o casamento com o
 * item que o jogador clicou e o bloco de resolução chegam na FASE 5. O formato
 * dos arquivos já é o definitivo, então nada aqui precisa ser reescrito depois.
 */

import { log, MODULE_ID, SETTINGS, setting } from "./constants.js";
import { atende } from "./condicoes.js";

/** Usado só se `_index.json` não puder ser lido. */
const ARQUIVOS_PADRAO = ["medicine", "defense", "buffs", "healing"];
let acoes = {};

async function listaDeArquivos() {
  try {
    const indice = await foundry.utils.fetchJsonWithTimeout(
      `modules/${MODULE_ID}/data/catalog/_index.json`);
    if (Array.isArray(indice?.arquivos) && indice.arquivos.length) return indice.arquivos;
  } catch (err) {
    log.warn("catálogo sem _index.json; usando a lista embutida —", err?.message ?? err);
  }
  return ARQUIVOS_PADRAO;
}

export const ActionCatalog = {
  async carregar() {
    acoes = {};
    for (const nome of await listaDeArquivos()) {
      try {
        const dados = await foundry.utils.fetchJsonWithTimeout(
          `modules/${MODULE_ID}/data/catalog/${nome}.json`);
        for (const [id, spec] of Object.entries(dados)) {
          if (id.startsWith("_")) continue;
          acoes[id] = { id, ...spec };
        }
      } catch (err) {
        log.error(`catálogo ${nome}.json falhou:`, err?.message ?? err);
      }
    }
    // O Mestre pode desligar entradas ou sobrescrever valores por mundo.
    const ajustes = setting(SETTINGS.CATALOG_OVERRIDES, {}) ?? {};
    for (const [id, mudancas] of Object.entries(ajustes)) {
      if (acoes[id]) acoes[id] = foundry.utils.mergeObject(acoes[id], mudancas, { inplace: false });
    }
    log.info(`${Object.keys(acoes).length} ações no catálogo`);
    return this;
  },

  get ids() { return Object.keys(acoes); },
  get ativas() { return Object.values(acoes).filter((a) => a.enabled !== false); },
  obter(id) { return acoes[id] ?? null; },

  /**
   * Este personagem pode fazer esta ação?
   *
   * Pedido do Will: *"as opções que aparecem no assistant devem ser apenas as
   * que o personagem pode realizar"*. Uma ação SEM requisitos declarados é
   * considerada disponível — ausência de requisito no dado não é ausência de
   * permissão, e esconder por omissão faria entradas novas sumirem em silêncio.
   */
  disponivel(spec, { origem, adaptador }) {
    return atende(spec?.requirements, { origem, adaptador });
  },

  /** As que este personagem pode fazer, já ordenadas como o painel as mostra. */
  paraAtor(origem, adaptador) {
    return this.ativas.map((spec) => ({
      spec,
      ...this.disponivel(spec, { origem, adaptador }),
    }));
  },
};
