/**
 * COMPANHEIROS ANIMAIS — e o Apoiar, do jeito que o Will descreveu:
 *
 *   > *"o apoiar é basicamente 'ativar' a habilidade de apoiar da criatura que
 *   > o personagem marcou como 'montado' a partir do nosso assistente"*
 *
 * É a leitura certa do problema, e ela evita a armadilha em que eu quase caí na
 * 1.3.0: NÃO é preciso catalogar os 99 benefícios de Apoiar, um por tipo de
 * bicho. O benefício já está na ficha do companheiro. O que falta é o
 * ENCANAMENTO — saber qual bicho é o seu, achar a ação dele, acioná-la, e pôr o
 * efeito em quem mandou.
 *
 * O QUE EU ENCONTREI NO `pf2e-animal-companions` (do Tikael, que também mantém
 * o conteúdo do sistema), e que decide todo este arquivo:
 *
 *   - **É um módulo só de compêndio.** O código dele inteiro tem 1.580 bytes e
 *     serve para mostrar um aviso de migração de Eidolon. Sem API, sem hooks,
 *     sem socket, sem nada a que se acoplar. A integração é 100% pelos DADOS.
 *   - **O companheiro é um ator `character`** com um item de classe cujo slug é
 *     `animal-companion` (ou `construct-companion`, ou `eidolon`).
 *   - **O Apoiar já está na ficha**: 102 das 103 ancestralidades concedem o item
 *     `<bicho>-support-benefit` por `GrantItem`. Então não preciso do compêndio
 *     no caminho normal — basta olhar a ficha do bicho.
 *   - **Acionar o Apoiar NÃO aplica o benefício.** O item tem `rules: []` em 69
 *     dos 99 casos, e o benefício vive num efeito SEPARADO, ligado só por um
 *     `@UUID[...]` no texto da descrição, que um humano clica. É o inverso do
 *     Tomar Cobertura: ali o sistema já aplicava e eu não podia repetir; aqui
 *     ninguém aplica, então aplicar é trabalho legítimo.
 *   - **Não existe vínculo companheiro↔dono em lugar nenhum.** Nem `master`,
 *     nem flag, nem nada. A marcação que o Will descreveu é a ÚNICA ligação que
 *     vai existir — e é por isso que ela mora numa flag nossa.
 *
 * FRAGILIDADES, declaradas de propósito. Estamos acoplados à FORMA DOS DADOS de
 * um módulo sem API versionada. Duas doem mais:
 *
 *   1. **oito benefícios têm `slug: null`** no JSON, então o casamento por slug
 *      não pode ser a única via — há um casamento por nome atrás dele;
 *   2. **a habilidade `mount` é prosa**, dentro do HTML da descrição da
 *      ancestralidade, em dois formatos diferentes. Raspar HTML é o que é; por
 *      isso o resultado é apenas informativo e o Will pode marcar à mão.
 */

import { FLAG_SCOPE, log, t } from "../../core/constants.js";

const ID_MODULO = "pf2e-animal-companions";

/** Os três tipos de companheiro que aquele módulo modela, pelo slug da classe. */
const CLASSES_DE_COMPANHEIRO = new Set(["animal-companion", "construct-companion", "eidolon"]);

/** O sufixo dos itens de Apoiar. Vale como slug e como fim de nome. */
const SUFIXO_APOIAR = "support-benefit";

/** Este ator é um companheiro? */
export function ehCompanheiro(ator) {
  try {
    if (ator?.type !== "character") return false;
    const slug = ator.class?.slug ?? null;
    if (slug && CLASSES_DE_COMPANHEIRO.has(slug)) return true;
    // Rede: o módulo acrescenta o trait `minion` pela classe. Sozinho não
    // serve (familiar também tem), mas com nome de classe batendo, serve.
    const nome = (ator.class?.name ?? "").toLowerCase();
    return nome.includes("companion") || nome.includes("eidolon");
  } catch { return false; }
}

/** Todos os companheiros que ESTE usuário enxerga — a lista da marcação. */
export function companheirosVisiveis() {
  try {
    return game.actors.filter((a) => ehCompanheiro(a) && a.testUserPermission(game.user, "OBSERVER"));
  } catch { return []; }
}

// --- o vínculo, que só existe porque nós o criamos -----------------------

/** O companheiro marcado por este personagem, ou null. */
export function companheiroDe(ator) {
  const uuid = ator?.flags?.[FLAG_SCOPE]?.companheiro ?? null;
  if (!uuid) return null;
  try {
    const achado = fromUuidSync(uuid);
    if (!achado) {
      log.debug(`companheiro marcado (${uuid}) não existe mais`);
      return null;
    }
    return achado;
  } catch { return null; }
}

/** Marca (ou desmarca, com null) o companheiro deste personagem. */
export async function marcarCompanheiro(ator, companheiro) {
  if (!ator) return null;
  if (!companheiro) {
    await ator.update({ [`flags.${FLAG_SCOPE}.-=companheiro`]: null });
    log.info(`${ator.name} não tem mais companheiro marcado`);
    return null;
  }
  await ator.update({ [`flags.${FLAG_SCOPE}.companheiro`]: companheiro.uuid });
  log.info(`${ator.name} marcou ${companheiro.name} como companheiro`);
  return companheiro;
}

// --- a ação de Apoiar, na ficha do bicho ---------------------------------

/**
 * O item de Apoiar do companheiro.
 *
 * Duas vias, e a segunda existe por um defeito nos dados: oito dos 99 itens têm
 * `slug: null` no JSON do módulo. O Foundry deriva um slug do nome em tempo de
 * carga e provavelmente acerta, mas "provavelmente" não é base para uma ação de
 * combate. O casamento por nome é insensível a maiúsculas porque um deles se
 * chama "Camel Support benefit", com b minúsculo, contra 98 com B maiúsculo.
 */
export function acaoDeApoiar(companheiro) {
  const itens = [...(companheiro?.itemTypes?.action ?? []), ...(companheiro?.itemTypes?.feat ?? [])];
  const porSlug = itens.find((i) => (i.slug ?? "").endsWith(SUFIXO_APOIAR));
  if (porSlug) return porSlug;
  const porNome = itens.find((i) => (i.name ?? "").toLowerCase().includes("support benefit"));
  if (porNome) log.debug(`Apoiar de ${companheiro?.name} achado pelo NOME (slug ausente nos dados)`);
  return porNome ?? null;
}

/**
 * O efeito que o benefício concede, extraído do `@UUID[...]` da descrição.
 *
 * Ler o UUID do texto é mais robusto que eu manter um mapa bicho→efeito com 99
 * linhas: acompanha o que o módulo publicar, inclusive conteúdo novo. E 22 dos
 * 99 benefícios NÃO têm efeito nenhum — isso não é erro, é o normal para eles,
 * e quem chama precisa tratar o null como caso esperado.
 */
export function efeitoDoApoiar(itemDeApoiar) {
  const html = itemDeApoiar?.system?.description?.value ?? "";
  const achado = /@UUID\[([^\]]+)\]/.exec(html);
  return achado?.[1] ?? null;
}

/**
 * A habilidade especial `mount`.
 *
 * Importa porque é ELA que o pedido do Will toca: *"You or an ally can ride your
 * animal companion... If it is carrying a rider, the animal companion can use
 * only its land Speed, and **it can't move and Support you on the same turn**.
 * However, if your companion has the mount special ability, it... ignores both
 * of these restrictions."*
 *
 * Ou seja, montado, um companheiro SEM `mount` tem de escolher entre andar e
 * Apoiar. O painel precisa avisar isso, e é a única coisa útil que dá para
 * dizer sobre montaria sem inventar regra.
 *
 * COMO ISTO É DESCOBERTO, e por que é frágil: o módulo não modela `mount` de
 * jeito nenhum — nem trait, nem item, nem flag. É prosa dentro do HTML da
 * ancestralidade, em dois formatos ("Special: mount" e "Special: @UUID[...]
 * {Mount}"). Raspar HTML é o que sobrou. O resultado é INFORMATIVO: se estiver
 * errado, ninguém é bloqueado por causa dele.
 */
export function temHabilidadeMount(companheiro) {
  try {
    const anc = companheiro?.itemTypes?.ancestry?.[0];
    const html = anc?.system?.description?.value ?? "";
    const bloco = /<strong>\s*Special\s*<\/strong>([\s\S]*?)<\/p>/i.exec(html)?.[1] ?? "";
    if (!bloco) return false;
    // A segunda forma linka a ação Montar do sistema; o id dela é estável.
    return /\bmount\b/i.test(bloco) || bloco.includes("PM5jvValFkbFH3TV");
  } catch { return false; }
}

/** Retrato do companheiro marcado, para o painel desenhar sem repetir lógica. */
export function panoramaDoCompanheiro(ator) {
  const companheiro = companheiroDe(ator);
  if (!companheiro) return { marcado: false };
  const apoiar = acaoDeApoiar(companheiro);
  return {
    marcado: true,
    companheiro,
    nome: companheiro.name,
    img: companheiro.img,
    apoiar,
    temApoiar: !!apoiar,
    efeitoUuid: apoiar ? efeitoDoApoiar(apoiar) : null,
    mount: temHabilidadeMount(companheiro),
  };
}

/**
 * ACIONA o Apoiar do companheiro marcado, e põe o benefício em quem mandou.
 *
 * Os dois passos são de camadas diferentes, de propósito:
 *
 *   1. `toMessage()` é exatamente o que acontece quando alguém clica na ação na
 *      ficha do bicho. O card no chat é o registro da ação, e é o que a mesa lê.
 *   2. aplicar o efeito é trabalho NOVO. O módulo de companheiros para no card
 *      e deixa um link para um humano clicar; ninguém automatiza este passo, e
 *      é justamente o que o Will quer que o assistente faça.
 */
export async function acionarApoiar(ator, { adaptador = null } = {}) {
  const panorama = panoramaDoCompanheiro(ator);
  if (!panorama.marcado) {
    return { ok: false, motivo: t("Companion.NoneMarked") };
  }
  if (!panorama.temApoiar) {
    return { ok: false, motivo: t("Companion.NoSupport", { nome: panorama.nome }) };
  }

  try {
    await panorama.apoiar.toMessage();
  } catch (err) {
    log.error(`card do Apoiar de ${panorama.nome} falhou:`, err?.message ?? err);
  }

  if (!panorama.efeitoUuid) {
    // 22 dos 99 são assim. É o normal deles, não defeito.
    log.info(`${panorama.nome}: Apoiar sem efeito no módulo — só o card`);
    return { ok: true, efeito: null, motivo: t("Companion.SupportNoEffect", { nome: panorama.nome }) };
  }

  const r = await adaptador?.applyUuid?.(panorama.efeitoUuid, [ator], {
    origem: panorama.companheiro,
    item: panorama.apoiar,
    etiqueta: `apoiar/${panorama.nome}`,
    repetir: true,     // apoiar de novo na rodada seguinte renova o benefício
  });

  return {
    ok: true,
    efeito: panorama.efeitoUuid,
    aplicados: r?.aplicados ?? 0,
    mount: panorama.mount,
    nome: panorama.nome,
  };
}
