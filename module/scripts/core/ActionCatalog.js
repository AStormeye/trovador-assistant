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
/**
 * Catálogos de OUTROS módulos (FASE 9, decisão P1 do Will). O Hieromancer é
 * homebrew do Eion: o catálogo dele mora no `eion-homebrew`, que o registra
 * aqui. O Assistant não sabe que o Eion existe (D1) e continua sendo só dado
 * (D6). Guardados à parte para sobreviver a um `carregar()` novo.
 */
const externos = new Map();
let carregado = false;

function mesclarExterno(fonte, dados) {
  for (const [id, spec] of Object.entries(dados ?? {})) {
    if (id.startsWith("_")) continue;
    if (acoes[id] && acoes[id]._fonte !== fonte) {
      log.warn(`catálogo de "${fonte}": a ação "${id}" já existe e foi mantida a original`);
      continue;
    }
    acoes[id] = { id, ...spec, _fonte: fonte };
  }
}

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
    for (const [fonte, dados] of externos) mesclarExterno(fonte, dados);
    carregado = true;
    // O Mestre pode desligar entradas ou sobrescrever valores por mundo.
    const ajustes = setting(SETTINGS.CATALOG_OVERRIDES, {}) ?? {};
    for (const [id, mudancas] of Object.entries(ajustes)) {
      if (acoes[id]) acoes[id] = foundry.utils.mergeObject(acoes[id], mudancas, { inplace: false });
    }
    log.info(`${Object.keys(acoes).length} ações no catálogo`);
    return this;
  },

  /**
   * Outro módulo registra um arquivo de catálogo (mesmo formato dos de
   * `data/catalog/`). Pode ser chamado antes ou depois do `ready`.
   * @param {string} fonte id do módulo que registra
   * @param {object} dados o conteúdo do arquivo
   */
  registrar(fonte, dados) {
    if (!fonte || !dados || typeof dados !== "object") throw new Error("catalog.registrar(fonte, dados)");
    externos.set(fonte, dados);
    if (carregado) mesclarExterno(fonte, dados);
    log.info(`catálogo externo "${fonte}": ${Object.keys(dados).filter((k) => !k.startsWith("_")).length} ação(ões)`);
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

  /**
   * A ação com uma VARIANTE aplicada.
   *
   * Heal e Harm são a mesma magia com três formas: 1 ação é toque, 2 ações são
   * 30 pés, 3 ações são uma emanação de 30 pés que pega todo mundo. Tratar como
   * três entradas separadas duplicaria a regra e deixaria as três livres para
   * divergir. Aqui a entrada é uma só e a variante só sobrescreve o `targeting`.
   */
  comVariante(spec, varianteId) {
    const v = (spec?.variants ?? []).find((x) => x.id === varianteId)
           ?? (spec?.variants ?? [])[0];
    if (!v) return spec;
    // FASE 9: a variante pode trocar MAIS que o alvo. Blessing e Malediction
    // são o mesmo Pronounce com efeito, imunidade e lado diferentes — então
    // tudo que a variante declara sobrescreve, e `targeting` continua mesclado
    // campo a campo (como no Heal/Harm).
    const { id, label, targeting, ...resto } = v;
    return {
      ...spec,
      ...resto,
      varianteAtiva: v.id,
      targeting: foundry.utils.mergeObject(
        spec.targeting ?? {}, targeting ?? {}, { inplace: false }),
    };
  },

  /** As que este personagem pode fazer, já ordenadas como o painel as mostra. */
  paraAtor(origem, adaptador) {
    return this.ativas.map((spec) => ({
      spec,
      ...this.disponivel(spec, { origem, adaptador }),
    }));
  },
};
