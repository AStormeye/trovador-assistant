/**
 * Imunidades e recargas — pedidos 3 e 4 do Will.
 *
 * As cinco formas que o Pathfinder usa, num modelo só:
 *
 *   | forma                              | basis     | scope      | exemplo            |
 *   |------------------------------------|-----------|------------|--------------------|
 *   | "temporarily immune for X"         | worldTime | global     | Treat Wounds, 1 h  |
 *   | "immune to YOUR X for Y"           | worldTime | per-origin | Battle Medicine    |
 *   | "can't do this again for X"        | worldTime | per-origin | Shield, 10 min     |
 *   | "Frequency: once per day"          | daily     | per-origin | feats e itens      |
 *   | cooldown por evento                | event     | global     | Treat Poison       |
 *
 * REGRA DE ARMAZENAMENTO: quando existe um efeito de compêndio para a coisa, a
 * verdade é o EFEITO NO ATOR, e quem o expira é o `EffectTracker` do sistema.
 * Isso evita um relógio paralelo e faz a imunidade aparecer no painel de efeitos
 * do PF2e como qualquer outra. Só quando não há efeito correspondente é que o
 * módulo guarda em flags, sempre com timestamps ABSOLUTOS.
 *
 * E a consulta NUNCA pergunta "o efeito existe?", e sim "existe e não venceu?"
 * (`!isExpired`). Efeito vencido pode continuar pendurado no ator se o Mestre
 * desligar a remoção automática — foi o problema que a FASE 2 resolveu.
 */

import { FLAG_SCOPE, log, t, rotulo } from "./constants.js";
import { aplicarOverrides } from "./condicoes.js";
import { TimeService } from "./TimeService.js";
import { SocketBridge } from "./SocketBridge.js";

let definicoes = {};
/** Definições registradas por outros módulos (FASE 9). Ver ActionCatalog.registrar. */
const externas = new Map();

export const CooldownRegistry = {
  /** Carrega `data/cooldowns.json`. Chamado no `ready`. */
  async carregar() {
    try {
      const url = `modules/trovador-assistant/data/cooldowns.json`;
      const dados = await foundry.utils.fetchJsonWithTimeout(url);
      definicoes = Object.fromEntries(
        Object.entries(dados).filter(([k]) => !k.startsWith("_")));
      for (const [, extra] of externas) Object.assign(definicoes, extra);
      log.info(`${Object.keys(definicoes).length} definições de cooldown carregadas`);
    } catch (err) {
      log.error("não consegui carregar cooldowns.json:", err?.message ?? err);
      definicoes = {};
    }
    return this;
  },

  /** Outro módulo registra definições de cooldown (mesmo formato de `cooldowns.json`). */
  registrar(fonte, dados) {
    const limpas = Object.fromEntries(Object.entries(dados ?? {}).filter(([k]) => !k.startsWith("_")));
    externas.set(fonte, limpas);
    Object.assign(definicoes, limpas);
    log.info(`cooldowns de "${fonte}": ${Object.keys(limpas).length}`);
    return this;
  },

  /**
   * Imunidades que nascem quando um efeito ACABA (`anchor: "effect-end"`).
   * "When a Blessing ends, each creature it affected becomes immune to your
   * Blessing for 10 minutes." Aplicar no clique seria errado duas vezes: a
   * imunidade bloquearia o Sustain, e nasceria antes do benefício acabar.
   * Chamado no `ready`; o adaptador ouve o fim, o dado diz o que nasce.
   */
  vigiarFins(adaptador) {
    if (!adaptador?.onEffectEnded) return this;
    const vigiados = () => new Set(Object.values(definicoes)
      .filter((d) => d.anchor === "effect-end" && d.watchEffect).map((d) => d.watchEffect));
    adaptador.onEffectEnded(vigiados, async ({ portador, origem, sourceId }) => {
      for (const [id, def] of Object.entries(definicoes)) {
        if (def.anchor !== "effect-end" || def.watchEffect !== sourceId) continue;
        try {
          const efetiva = this.efetiva(id, { origem, alvo: portador, adaptador });
          await adaptador.applyCooldown(portador, efetiva, { origem, alvo: portador, item: null, comeco: null });
          log.info(`${id}: nasceu em ${portador.name} no fim do efeito (origem ${origem?.name ?? "?"})`);
        } catch (err) {
          log.error(`${id} no fim do efeito:`, err?.message ?? err);
        }
      }
    });
    return this;
  },

  get ids() { return Object.keys(definicoes); },
  definicao(id) { return definicoes[id] ?? null; },

  /** A definição com os `overrides` já aplicados para este par origem/alvo. */
  efetiva(id, { origem, alvo, adaptador }) {
    const base = definicoes[id];
    if (!base) return null;
    return { id, ...aplicarOverrides(base, { origem, alvo, adaptador }) };
  },

  /**
   * Está em vigor agora?
   * @returns {{ativo: boolean, endsAt: number|null, restante: number|null,
   *            escopo: string, detalhe: string|null, fonte: object|null}}
   */
  consultar(id, { origem, alvo, adaptador }) {
    const def = this.efetiva(id, { origem, alvo, adaptador });
    if (!def) return { ativo: false, endsAt: null, restante: null, escopo: "?", detalhe: null, fonte: null };

    const portador = def.appliesTo === "origin" ? origem : alvo;
    const achado = adaptador?.findCooldown?.(portador, def, origem) ?? null;

    if (!achado) {
      return { ativo: false, endsAt: null, restante: null, escopo: def.scope, detalhe: null, fonte: null };
    }

    const restante = achado.endsAt != null ? achado.endsAt - TimeService.now() : null;
    return {
      ativo: true,
      endsAt: achado.endsAt ?? null,
      restante,
      escopo: def.scope,
      origens: achado.origens ?? [],
      entradas: achado.entradas ?? null,
      detalhe: this.descrever(def, achado, restante),
      fonte: achado,
    };
  },

  /**
   * "imune ao Tratar Ferimentos de Azzik até 14:20 (faltam 43 min)"
   *
   * O nome do curandeiro entra porque o Will pediu — e porque sem ele a
   * mensagem não responde à pergunta que o jogador realmente faz, que é "posso
   * eu tratar, ou só o outro é que não pode?".
   */
  descrever(def, achado, restante) {
    // `short` é o nome da AÇÃO ("Guidance"); `label` é o nome do EFEITO
    // ("Immune to Guidance"). A frase "imune a {nome}" quer o primeiro — com o
    // label saía "imune a Immune to Guidance" (revisão de 2026-10-23).
    const nome = rotulo(def.short ?? def.label, def.id);
    const origens = achado.origens ?? [];
    const de = origens.length ? origens.join(", ") : null;

    // O TEXTO TEM DE DIZER A REGRA CERTA. Apontado pelo Will na 0.9.0: dizer
    // "imune ao Tratar Ferimentos DE SYLVETH" sugere que outro curandeiro
    // poderia tratar — e não poderia, porque essa imunidade é global. O
    // possessivo só cabe quando o escopo é per-origin, que é o caso da Medicina
    // de Batalha. Na imunidade global, quem causou vai entre parênteses, como
    // informação, não como condição.
    const global = def.scope !== "per-origin";

    if (achado.endsAt == null) {
      if (!de) return t("Cooldown.ActiveNoTime", { nome });
      return t(global ? "Cooldown.ActiveNoTimeBy" : "Cooldown.ActiveNoTimeFrom", { nome, de });
    }
    const dados = {
      nome, de,
      ate: TimeService.format(achado.endsAt),
      falta: TimeService.formatDuration(Math.max(0, restante ?? 0)),
    };
    if (!de) return t("Cooldown.Active", dados);
    return t(global ? "Cooldown.ActiveBy" : "Cooldown.ActiveFrom", dados);
  },

  /**
   * Aplica. `inicioEm` existe por causa do Treat Wounds: a imunidade de 1 hora
   * começa no INÍCIO dos 10 minutos de tratamento, não no fim — "once per hour,
   * not once per 70 minutes". Quem declara a atividade passa o carimbo do começo.
   */
  async aplicar(id, { origem, alvo, adaptador, inicioEm = null, item = null }) {
    const def = this.efetiva(id, { origem, alvo, adaptador });
    if (!def) throw new Error(`cooldown "${id}" não existe`);

    const portador = def.appliesTo === "origin" ? origem : alvo;
    const comeco = def.anchor === "activity-start" && inicioEm != null ? inicioEm : TimeService.now();

    log.debug(`aplicando ${id} em ${portador?.name} (escopo ${def.scope}, ${def.durationSeconds}s, início ${comeco})`);

    return SocketBridge.executeAsGM("cooldown.aplicar", {
      definicao: def,
      portadorUuid: portador?.uuid,
      origemUuid: origem?.uuid,
      alvoUuid: alvo?.uuid,
      itemUuid: item?.uuid ?? null,
      comeco,
    });
  },

  /**
   * Remove — para desfazer um erro, não para burlar a regra.
   * `origens` (uuids de atores) limita a remoção a curandeiros específicos do
   * efeito agrupado; sem ela, vale o escopo da definição.
   */
  async limpar(id, { origem, alvo, adaptador, origens = null }) {
    const def = this.efetiva(id, { origem, alvo, adaptador });
    if (!def) return null;
    const portador = def.appliesTo === "origin" ? origem : alvo;
    return SocketBridge.executeAsGM("cooldown.limpar", {
      definicao: def,
      portadorUuid: portador?.uuid,
      origemUuid: origem?.uuid,
      origens,
    });
  },

  /** Panorama de um ator: o que está em vigor sobre ele agora. */
  panorama(alvo, { origem, adaptador }) {
    return this.ids
      .map((id) => ({ id, ...this.consultar(id, { origem, alvo, adaptador }) }))
      .filter((c) => c.ativo);
  },

  /** Handlers de socket. Chamado uma vez, no `ready`. */
  registrarHandlers(adaptador) {
    SocketBridge.register("cooldown.aplicar", async (p) => {
      const portador = await fromUuid(p.portadorUuid);
      const origem = p.origemUuid ? await fromUuid(p.origemUuid) : null;
      const alvo = p.alvoUuid ? await fromUuid(p.alvoUuid) : null;
      const item = p.itemUuid ? await fromUuid(p.itemUuid) : null;
      return adaptador.applyCooldown(portador, p.definicao, { origem, alvo, item, comeco: p.comeco });
    });
    SocketBridge.register("cooldown.limpar", async (p) => {
      const portador = await fromUuid(p.portadorUuid);
      const origem = p.origemUuid ? await fromUuid(p.origemUuid) : null;
      return adaptador.clearCooldown(portador, p.definicao, origem, { origens: p.origens ?? null });
    });
    return this;
  },
};

/** Chave das flags, para cooldowns sem efeito de compêndio. */
export const CHAVE_FLAGS = `flags.${FLAG_SCOPE}.cooldowns`;
