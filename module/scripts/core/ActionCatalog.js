/**
 * Catálogo de ações — dados, não código (decisão D6).
 *
 * Na FASE 4 ele só carrega e entrega. A validação por schema, o casamento com o
 * item que o jogador clicou e o bloco de resolução chegam na FASE 5. O formato
 * dos arquivos já é o definitivo, então nada aqui precisa ser reescrito depois.
 */

import { log, MODULE_ID, SETTINGS, setting } from "./constants.js";

const ARQUIVOS = ["medicine", "defense"];
let acoes = {};

export const ActionCatalog = {
  async carregar() {
    acoes = {};
    for (const nome of ARQUIVOS) {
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
};
