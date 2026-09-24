/**
 * Efeitos e cooldowns no Pathfinder 2e.
 *
 * O sistema PUBLICA os efeitos de imunidade no compêndio e NÃO os aplica
 * sozinho — o pedido para automatizar isso foi aberto no repositório do PF2e e
 * fechado como "not planned". É exatamente a lacuna que este módulo preenche.
 *
 * Tudo aqui roda no Mestre eleito, chamado pelo SocketBridge.
 */

import { FLAG_SCOPE, log } from "../../core/constants.js";

const UNIDADES = { rounds: 6, minutes: 60, hours: 3600, days: 86400 };

/** `start.value` + duração, em segundos de mundo. Null quando ilimitado. */
function fimDoEfeito(efeito) {
  const d = efeito?.system?.duration;
  if (!d || d.unit === "unlimited" || d.unit === "encounter") return null;
  const inicio = efeito.system.start?.value ?? 0;
  return inicio + (d.value ?? 0) * (UNIDADES[d.unit] ?? 0);
}

/**
 * Procura o cooldown no ator.
 *
 * O `scope` decide a pergunta:
 *   global     → "existe este efeito, de quem quer que seja?"
 *   per-origin → "existe este efeito VINDO DESTA origem?"
 *
 * E a checagem é sempre `!isExpired`, nunca a mera presença: um efeito vencido
 * pode continuar no ator se a remoção automática do sistema estiver desligada.
 */
export function procurarCooldown(ator, definicao, origemAtor) {
  if (!ator) return null;

  if (definicao.effectUuid) {
    const achado = ator.itemTypes?.effect?.find((e) => {
      if (e.sourceId !== definicao.effectUuid) return false;
      if (e.isExpired) return false;
      if (definicao.scope !== "per-origin") return true;
      return e.system?.context?.origin?.actor === origemAtor?.uuid;
    });
    if (achado) {
      return { tipo: "effect", id: achado.id, nome: achado.name, endsAt: fimDoEfeito(achado), efeito: achado };
    }
  }

  // Sem efeito de compêndio: flags, com timestamps absolutos.
  const guardados = ator.flags?.[FLAG_SCOPE]?.cooldowns ?? {};
  const registro = guardados[chaveFlag(definicao, origemAtor)];
  if (!registro) return null;
  if (registro.endsAt != null && registro.endsAt <= game.time.worldTime) return null;
  return { tipo: "flag", ...registro };
}

function chaveFlag(definicao, origemAtor) {
  return definicao.scope === "per-origin"
    ? `${definicao.id}::${origemAtor?.id ?? "?"}`
    : definicao.id;
}

/**
 * Aplica o cooldown. Monta o `system.context` completo, porque é ele que torna
 * o escopo per-origin possível: sem `context.origin.actor` gravado não há como
 * distinguir "imune ao Battle Medicine DELE" de "imune ao de qualquer um".
 */
export async function aplicarCooldown(portador, definicao, { origem, alvo, item, comeco }) {
  if (!portador) throw new Error("cooldown sem portador");

  if (definicao.effectUuid) {
    const doc = await fromUuid(definicao.effectUuid);
    if (!doc) throw new Error(`efeito ${definicao.effectUuid} não encontrado no compêndio`);

    const fonte = doc.toObject();
    fonte._id = null;
    fonte.system.context = {
      origin: {
        actor: origem?.uuid ?? null,
        token: origem?.getActiveTokens?.(true, true)?.[0]?.uuid ?? null,
        item: item?.uuid ?? null,
        spellcasting: null,
        rollOptions: item?.getOriginData?.()?.rollOptions ?? [],
      },
      target: alvo ? { actor: alvo.uuid, token: alvo.getActiveTokens?.(true, true)?.[0]?.uuid ?? null } : null,
      roll: null,
    };
    // O carimbo de início é o que faz a janela do Treat Wounds cobrir os 10 min
    // de tratamento em vez de começar depois deles.
    fonte.system.start = { value: comeco ?? game.time.worldTime, initiative: null };

    // Se a definição encurtou a duração (Continual Recovery, Godless Healing),
    // o efeito do compêndio precisa ser ajustado — senão ele traz a duração cheia.
    ajustarDuracao(fonte, definicao.durationSeconds);

    const [criado] = await portador.createEmbeddedDocuments("Item", [fonte]);
    log.info(`cooldown ${definicao.id} aplicado em ${portador.name}` +
             (definicao.aplicado?.length ? ` (override: ${definicao.aplicado.join(", ")})` : ""));
    return { tipo: "effect", id: criado?.id ?? null };
  }

  const registro = {
    id: definicao.id,
    startedAt: comeco ?? game.time.worldTime,
    endsAt: (comeco ?? game.time.worldTime) + (definicao.durationSeconds ?? 0),
    origem: origem?.id ?? null,
  };
  await portador.update({ [`flags.${FLAG_SCOPE}.cooldowns.${chaveFlag(definicao, origem)}`]: registro });
  return { tipo: "flag", ...registro };
}

/** Converte segundos para a unidade que o efeito do compêndio já usa. */
function ajustarDuracao(fonte, segundos) {
  if (!Number.isFinite(segundos)) return;
  const unidade = fonte.system?.duration?.unit;
  const fator = UNIDADES[unidade];
  if (!fator) return;
  const valor = Math.round(segundos / fator);
  if (valor > 0 && valor !== fonte.system.duration.value) {
    log.debug(`duração ajustada: ${fonte.system.duration.value} → ${valor} ${unidade}`);
    fonte.system.duration.value = valor;
  }
}

export async function limparCooldown(portador, definicao, origemAtor) {
  if (!portador) return null;
  const achado = procurarCooldown(portador, definicao, origemAtor);
  if (!achado) return null;

  if (achado.tipo === "effect") {
    await portador.deleteEmbeddedDocuments("Item", [achado.id]);
  } else {
    await portador.update({ [`flags.${FLAG_SCOPE}.cooldowns.-=${chaveFlag(definicao, origemAtor)}`]: null });
  }
  log.info(`cooldown ${definicao.id} removido de ${portador.name}`);
  return achado;
}

/** O ator tem este feat? Usado pelas condições `feat:` e `target-feat:`. */
export function temFeat(ator, slug) {
  if (!ator || !slug) return false;
  try {
    return ator.itemTypes?.feat?.some((f) => f.slug === slug) ?? false;
  } catch { return false; }
}

/** Imunidade nativa do sistema (IWR), consultada antes de tentar aplicar. */
export function imuneA(ator, efeitoOuSlug) {
  try { return ator?.isImmuneTo?.(efeitoOuSlug) ?? false; }
  catch { return false; }
}
