/**
 * VÍNCULOS — quem é familiar, companheiro ou montaria de quem.
 *
 * Pedido do Will: *"Que seja possível (através do assistant) definir qual ficha
 * de qual personagem é um familiar, animal companion e etc de outro."*
 *
 * POR QUE ISTO PRECISA EXISTIR. O Foundry e o Pathfinder 2e não guardam essa
 * relação em lugar nenhum, com uma exceção estreita: o ator do tipo `familiar`
 * tem um campo `master`. Companheiro animal **não é** um `familiar` — o módulo
 * de companheiros usa fichas de `character` — então para ele não existe vínculo
 * nativo, e para montaria não existe conceito nenhum.
 *
 * Então o vínculo é nosso, e por isso ele é EXPLÍCITO: quem marca é a pessoa,
 * no painel. Nada de adivinhar por dono, por nome parecido ou por estar na
 * mesma party — heurísticas que acertam quase sempre e erram no momento em que
 * há dois cavalos na cena.
 *
 * FORMA DO DADO, na ficha de quem manda:
 *
 *   flags["trovador-assistant"].vinculos = [
 *     { uuid: "Actor.xxx", papel: "mount", nome: "Rocinante" },
 *     { uuid: "Actor.yyy", papel: "familiar", nome: "Fblthp" },
 *   ]
 *
 * O `nome` é redundante de propósito: se a ficha for apagada, a lista ainda diz
 * o que havia ali, em vez de mostrar um uuid morto.
 */

import { FLAG_SCOPE, log, rotulo } from "../../core/constants.js";

/**
 * APAGAR uma chave de flag, na sintaxe que a versão do Foundry aceita.
 *
 * O `"-=chave": null` funcionou por anos e no Foundry 14 passou a cuspir um
 * aviso de depreciação por escrita — o console do Will encheu deles. Na 15 ele
 * some de vez. A forma nova é um operador; este atalho usa o que existir.
 */
export function apagar() {
  const Op = foundry?.data?.operators?.ForcedDeletion;
  return Op ? new Op() : null;
}

/** Os papéis que um vínculo pode ter. A ordem é a que aparece no seletor. */
export const PAPEIS = ["mount", "eidolon", "companion", "familiar", "minion", "other"];

/** Rótulo traduzido de um papel. */
export const rotuloDoPapel = (papel) =>
  rotulo(`TROVADOR-ASSISTANT.Bond.Role.${papel}`, papel);

/**
 * Os vínculos deste ator, já resolvidos.
 *
 * Migra em silêncio a flag `companheiro` da 1.3.1, que guardava um uuid solto.
 * Quem já tinha marcado um companheiro não perde a marcação.
 */
export function vinculosDe(ator) {
  const brutos = ator?.flags?.[FLAG_SCOPE]?.vinculos;
  const lista = Array.isArray(brutos) ? [...brutos] : [];

  const antigo = ator?.flags?.[FLAG_SCOPE]?.companheiro ?? null;
  if (antigo && !lista.some((v) => v.uuid === antigo)) {
    lista.push({ uuid: antigo, papel: "companion", nome: null });
  }

  return lista.map((v) => {
    let ficha = null;
    try { ficha = fromUuidSync(v.uuid) ?? null; } catch { ficha = null; }
    return {
      ...v,
      ator: ficha,
      nome: ficha?.name ?? v.nome ?? "?",
      /** A ficha sumiu do mundo; a linha fica, apagada, para a pessoa limpar. */
      orfao: !ficha,
    };
  });
}

/** O vínculo com este papel, ou null. Montaria e companheiro são um só na prática. */
export function vinculoComPapel(ator, ...papeis) {
  const quer = new Set(papeis);
  return vinculosDe(ator).find((v) => quer.has(v.papel) && !v.orfao) ?? null;
}

/** Grava a lista inteira. Quem chama monta a lista; aqui só se escreve. */
export async function gravarVinculos(ator, lista) {
  const limpa = (lista ?? [])
    .filter((v) => v?.uuid && PAPEIS.includes(v.papel))
    .map((v) => ({ uuid: v.uuid, papel: v.papel, nome: v.nome ?? null }));
  await ator.update({
    [`flags.${FLAG_SCOPE}`]: {
      vinculos: limpa,
      // A flag antiga morre na primeira gravação, já migrada.
      ...(ator.flags?.[FLAG_SCOPE]?.companheiro !== undefined ? { companheiro: apagar() } : {}),
    },
  });
  log.info(`${ator.name}: ${limpa.length} vínculo(s) gravado(s)`);
  return limpa;
}

/** Acrescenta ou atualiza um vínculo. Um ator só pode ter um papel por vez. */
export async function vincular(ator, outro, papel = "companion") {
  if (!ator || !outro) return null;
  if (ator === outro) { log.warn("um ator não se vincula a si mesmo"); return null; }
  const lista = vinculosDe(ator).filter((v) => v.uuid !== outro.uuid);
  lista.push({ uuid: outro.uuid, papel, nome: outro.name });
  await gravarVinculos(ator, lista);
  return { uuid: outro.uuid, papel, nome: outro.name, ator: outro };
}

/** Desfaz o vínculo com este ator (ou com este uuid). */
export async function desvincular(ator, outroOuUuid) {
  const uuid = typeof outroOuUuid === "string" ? outroOuUuid : outroOuUuid?.uuid;
  if (!ator || !uuid) return false;
  const lista = vinculosDe(ator).filter((v) => v.uuid !== uuid);
  await gravarVinculos(ator, lista);
  return true;
}

/**
 * O caminho INVERSO: quem tem este ator como vínculo?
 *
 * Varre os atores do mundo. É uma varredura, sim — mas roda em clique de
 * interface, nunca em laço de desenho, e a alternativa (guardar o ponteiro nos
 * dois lados) dobra as chances de os dois discordarem.
 */
export function donoDe(ator) {
  if (!ator?.uuid) return null;
  try {
    for (const a of game.actors) {
      if (a === ator) continue;
      const brutos = a.flags?.[FLAG_SCOPE]?.vinculos;
      if (!Array.isArray(brutos)) continue;
      const achado = brutos.find((v) => v.uuid === ator.uuid);
      if (achado) return { ator: a, papel: achado.papel };
    }
  } catch (err) {
    log.debug("busca de dono falhou:", err?.message ?? err);
  }
  return null;
}

/** Candidatos a vínculo: atores que este usuário enxerga e que não são ele. */
/**
 * Candidatos a vínculo.
 *
 * O filtro apertou depois do teste do Will: com `OBSERVER` a lista trazia o
 * BESTIÁRIO INTEIRO — warsworn, sombras, zumbis, e uma chuva de retratos 404 no
 * console. Ninguém vincula um zumbi de outra campanha como familiar.
 *
 * O recorte agora é o que faz sentido para a pergunta: bichos que a pessoa
 * CONTROLA (familiar, companheiro, montaria são fichas dela ou do grupo), mais
 * os companheiros e familiares que ela ao menos enxerga — porque o cavalo do
 * NPC aliado pode ser vinculado pelo Mestre.
 */
export function candidatosAVinculo(ator) {
  try {
    const ehBicho = (a) =>
      a.type === "familiar"
      || (a.type === "character" && ["animal-companion", "construct-companion", "eidolon"]
            .includes(a.class?.slug ?? ""));
    return game.actors.filter((a) => {
      if (a === ator) return false;
      if (!["character", "npc", "familiar"].includes(a.type)) return false;
      if (a.testUserPermission(game.user, "OWNER")) return true;
      return ehBicho(a) && a.testUserPermission(game.user, "OBSERVER");
    });
  } catch { return []; }
}
