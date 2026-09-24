/**
 * Fazer a imunidade IMPEDIR, não só avisar.
 *
 * Achado da primeira rodada de teste da 0.4.0, nas palavras do Will: *"Mesmo com
 * a Imunidade, o Shield continua sendo lançado e continua afetando a
 * personagem."* Estava certo: a 0.4.0 sabia responder "está imune", mas nada
 * consultava essa resposta na hora em que a magia era lançada de verdade, fora
 * do painel.
 *
 * São dois pontos de bloqueio, e os dois são necessários:
 *
 *   1. O CARD DE CHAT — impede o lançamento. Sem isto a magia "acontece" na
 *      mesa, mesmo que nada seja aplicado.
 *   2. A CRIAÇÃO DO EFEITO — impede a consequência mecânica. Sem isto, qualquer
 *      outro caminho (arrastar o efeito, macro de terceiro, automação de outro
 *      módulo) ainda mexeria na ficha.
 *
 * CUIDADO DELIBERADO com o bloqueio do card: ele só vale para cooldowns que
 * moram em QUEM AGE (`appliesTo: "origin"` — hoje, o Escudo). Imunidade que mora
 * no alvo não pode ser julgada aqui, porque na hora do card ainda não se sabe
 * com certeza em quem a ação vai cair; julgar por palpite recusaria ações
 * legítimas, que é um defeito pior do que deixar passar.
 *
 * E tudo isto é desligável (`enforceCooldowns`): um Mestre pode querer o módulo
 * só como informante.
 */

import { FLAG_SCOPE, SETTINGS, log, setting, t, rotulo } from "../../core/constants.js";
import { ActionCatalog } from "../../core/ActionCatalog.js";
import { CooldownRegistry } from "../../core/CooldownRegistry.js";
import { abrirPorEfeito } from "../../apps/ImmunityDialog.js";

/** Marca uma operação como "vinda do módulo" para não bloquear a si mesma. */
export const PASSE_LIVRE = { [FLAG_SCOPE]: { bypass: true } };

const uuidDeOrigem = (doc, dados) =>
  dados?._stats?.compendiumSource
  ?? doc?._stats?.compendiumSource
  ?? doc?.sourceId
  ?? dados?.flags?.core?.sourceId
  ?? null;

/** A entrada do catálogo cujo efeito é este. */
function acaoDoEfeito(uuid) {
  if (!uuid) return null;
  return ActionCatalog.ativas.find((a) => a.effectUuid === uuid) ?? null;
}

/** A entrada do catálogo cujo item é este (pelo slug declarado em `match`). */
function acaoDoItem(item) {
  if (!item?.slug) return null;
  return ActionCatalog.ativas.find((a) => (a.match?.slugs ?? []).includes(item.slug)) ?? null;
}

/**
 * O primeiro cooldown em vigor que impede esta ação, ou null.
 * @param {"origin"|"any"} escopo quais cooldowns considerar
 */
function impedimento(spec, { origem, alvo, adaptador, escopo = "any" }) {
  for (const id of spec?.cooldowns ?? []) {
    const def = CooldownRegistry.definicao(id);
    if (!def) continue;
    if (escopo === "origin" && def.appliesTo !== "origin") continue;
    const c = CooldownRegistry.consultar(id, { origem, alvo, adaptador });
    if (c.ativo) return { id, ...c };
  }
  return null;
}

function avisar(spec, bloqueio) {
  ui.notifications?.warn(t("Enforce.Blocked", {
    acao: rotulo(spec.label, spec.id),
    motivo: bloqueio.detalhe ?? "",
  }));
  log.info(`bloqueado: ${spec.id} (${bloqueio.id})`);
}

export function registrarBloqueios(adaptador) {
  /** 2. a consequência mecânica */
  Hooks.on("preCreateItem", (item, dados, opcoes) => {
    if (!setting(SETTINGS.ENFORCE_COOLDOWNS, true)) return true;
    if (opcoes?.[FLAG_SCOPE]?.bypass) return true;
    if (item?.type !== "effect") return true;

    const portador = item.parent;
    if (!(portador instanceof Actor)) return true;

    // Um efeito agrupado é nosso: nunca bloquear a própria imunidade.
    if (foundry.utils.getProperty(dados ?? {}, `flags.${FLAG_SCOPE}.grupo`)) return true;

    const spec = acaoDoEfeito(uuidDeOrigem(item, dados));
    if (!spec) return true;

    // Quem lançou, quando o efeito trouxer essa informação; senão, o portador.
    const uuidOrigem = dados?.system?.context?.origin?.actor
                    ?? item?.system?.context?.origin?.actor ?? null;
    const origem = (uuidOrigem ? fromUuidSync(uuidOrigem) : null) ?? portador;

    const bloqueio = impedimento(spec, { origem, alvo: portador, adaptador });
    if (!bloqueio) return true;
    avisar(spec, bloqueio);
    return false;
  });

  /** 1. o lançamento */
  Hooks.on("preCreateChatMessage", (msg, dados) => {
    if (!setting(SETTINGS.ENFORCE_COOLDOWNS, true)) return true;

    const uuidItem = dados?.flags?.pf2e?.origin?.uuid;
    if (!uuidItem) return true;

    const item = fromUuidSync(uuidItem);
    const spec = acaoDoItem(item);
    if (!spec) return true;

    const origem = item?.actor ?? ChatMessage.getSpeakerActor?.(dados.speaker ?? {}) ?? null;
    if (!origem) return true;

    // Só cooldowns de quem age — ver o comentário no topo.
    const bloqueio = impedimento(spec, { origem, alvo: origem, adaptador, escopo: "origin" });
    if (!bloqueio) return true;
    avisar(spec, bloqueio);
    return false;
  });

  /**
   * 3. APAGAR UM GRUPO INTEIRO SEM PERGUNTAR.
   *
   * Achado do teste da 0.5.0: apagar a imunidade pelo painel de efeitos removia
   * TODOS os curandeiros de uma vez. Eu tinha interceptado só o botão direito do
   * painel de efeitos — mas o efeito pode ser apagado de meia dúzia de lugares
   * (aba de efeitos da ficha, HUD do token, macro de terceiro), e cada um deles
   * apagava o grupo inteiro em silêncio.
   *
   * A guarda certa não é na UI, é na exclusão: qualquer tentativa de apagar um
   * grupo com MAIS DE UM curandeiro é recusada e vira o pop-up de escolha. Com
   * um curandeiro só não há ambiguidade, então passa direto.
   */
  Hooks.on("preDeleteItem", (item, opcoes) => {
    if (opcoes?.[FLAG_SCOPE]?.bypass) return true;
    const grupo = adaptador?.groupOf?.(item);
    if (!grupo || (grupo.entradas?.length ?? 0) < 2) return true;

    // O hook é síncrono; a janela abre depois de a exclusão já ter sido negada.
    setTimeout(() => abrirPorEfeito(item, adaptador), 0);
    ui.notifications?.info(t("Immunity.AskedWhich", { n: grupo.entradas.length }));
    return false;
  });

  log.debug("bloqueios de cooldown registrados (card de chat, criação de efeito, exclusão de grupo)");
}
