/**
 * Efeitos e cooldowns no Pathfinder 2e.
 *
 * O sistema PUBLICA os efeitos de imunidade no compêndio e NÃO os aplica
 * sozinho — o pedido para automatizar isso foi aberto no repositório do PF2e e
 * fechado como "not planned". É exatamente a lacuna que este módulo preenche.
 *
 * ── AGRUPAMENTO (pedido do Will, 0.5.0) ──────────────────────────────────────
 * A Medicina de Batalha é imunidade POR CURANDEIRO. Um efeito por curandeiro
 * enche o painel de efeitos do paciente com ícones idênticos, e nenhum deles diz
 * de quem veio. Então, para toda imunidade que mora NO ALVO, existe UM efeito só
 * e a lista de curandeiros vive numa flag:
 *
 *   flags["trovador-assistant"].grupo = {
 *     definicao: "battle-medicine-immunity",
 *     base: "Effect: Battle Medicine Immunity",
 *     entradas: [{ origem: "Actor.xxx", nome: "Azzik", startedAt, endsAt }, ...]
 *   }
 *
 * QUEM MANDA NO BLOQUEIO É A ENTRADA, não a duração do efeito. A duração do
 * efeito serve só para o `EffectTracker` do sistema apagar o ícone quando a
 * última entrada vencer — por isso ela é arredondada para cima sem dó. Assim o
 * módulo não briga com o motor de expiração do sistema (R5) e ainda assim cada
 * curandeiro tem o seu próprio relógio.
 *
 * O Escudo continua com um efeito simples: a recarga é de quem lançou, não tem
 * "vários curandeiros" possível.
 *
 * Tudo aqui roda no Mestre eleito, chamado pelo SocketBridge.
 */

import { FLAG_SCOPE, log, rotulo } from "../../core/constants.js";
import { apagar } from "./bonds.js";
import { slugDoItem } from "./actions.js";

const UNIDADES = { rounds: 6, minutes: 60, hours: 3600, days: 86400 };

/**
 * Passe livre para as escritas do próprio módulo.
 *
 * Sem isto, o bloqueio de `enforcement.js` poderia recusar a criação da própria
 * imunidade — o módulo impedindo a si mesmo, que é o tipo de laço que só
 * aparece em mesa, tarde.
 */
const NOSSO = { [FLAG_SCOPE]: { bypass: true } };

/** `start.value` + duração, em segundos de mundo. Null quando ilimitado. */
function fimDoEfeito(efeito) {
  const d = efeito?.system?.duration;
  if (!d || d.unit === "unlimited" || d.unit === "encounter") return null;
  const inicio = efeito.system.start?.value ?? 0;
  return inicio + (d.value ?? 0) * (UNIDADES[d.unit] ?? 0);
}

/**
 * Esta definição usa efeito agrupado?
 * Regra: sim quando o efeito mora no ALVO (é lá que vários curandeiros se
 * acumulam). `group` no JSON tem a última palavra, para o dado mandar no código.
 */
function ehAgrupado(definicao) {
  return definicao.group ?? (definicao.appliesTo !== "origin");
}

const grupoDe = (efeito) => efeito?.flags?.[FLAG_SCOPE]?.grupo ?? null;

const entradasVivas = (grupo, agora) =>
  (grupo?.entradas ?? []).filter((e) => e.endsAt == null || e.endsAt > agora);

function acharEfeitoGrupo(ator, definicao) {
  return ator?.itemTypes?.effect?.find(
    (e) => grupoDe(e)?.definicao === definicao.id) ?? null;
}

/** Nome visível: com um curandeiro, o nome dele; com vários, a contagem. */
function nomeDoGrupo(base, entradas) {
  if (!entradas.length) return base;
  if (entradas.length === 1) return `${base} (${entradas[0].nome})`;
  return `${base} (${entradas.length})`;
}

/**
 * Converte segundos numa duração que o efeito do PF2e entende, arredondando
 * PARA CIMA. O ícone pode sobreviver alguns segundos a mais que a imunidade —
 * não importa, porque quem bloqueia é a entrada.
 */
function duracaoDe(segundos) {
  for (const unit of ["days", "hours", "minutes"]) {
    const fator = UNIDADES[unit];
    if (segundos >= fator) return { value: Math.ceil(segundos / fator), unit };
  }
  return { value: Math.max(1, Math.ceil(segundos / UNIDADES.rounds)), unit: "rounds" };
}

/**
 * Procura o cooldown no ator.
 *
 * O `scope` decide a pergunta:
 *   global     → "existe este efeito, de quem quer que seja?"
 *   per-origin → "existe este efeito VINDO DESTA origem?"
 *
 * E a checagem é sempre "não venceu", nunca a mera presença: um efeito vencido
 * pode continuar no ator se a remoção automática do sistema estiver desligada.
 */
export function procurarCooldown(ator, definicao, origemAtor) {
  if (!ator) return null;
  const agora = game.time.worldTime;

  // 1. efeito agrupado (o caminho novo)
  if (ehAgrupado(definicao)) {
    const efeito = acharEfeitoGrupo(ator, definicao);
    if (efeito) {
      const vivas = entradasVivas(grupoDe(efeito), agora);
      const relevantes = definicao.scope === "per-origin"
        ? vivas.filter((e) => e.origem === origemAtor?.uuid)
        : vivas;
      if (relevantes.length) {
        const ultima = relevantes.reduce((a, b) =>
          (b.endsAt ?? Infinity) > (a.endsAt ?? Infinity) ? b : a);
        return {
          tipo: "grupo",
          id: efeito.id,
          nome: efeito.name,
          endsAt: ultima.endsAt ?? null,
          origens: relevantes.map((e) => e.nome),
          entradas: vivas,
          efeito,
        };
      }
    }
  }

  // 2. efeito simples — o Escudo, e o que a 0.4.0 tiver deixado pelo caminho
  //
  // REGRESSÃO DA 1.0.0, achada no teste do Will (`TA.escrita()` acusou
  // "Glass Shield em recarga NÃO bloqueia o Escudo comum" e as duas do Rousing
  // Splash). A 1.0.0 passou a criar um efeito DE VERDADE mesmo para a recarga
  // que não tem documento no compêndio — mas esta busca continuou exigindo
  // `definicao.effectUuid`. Resultado: o efeito era escrito e nunca mais
  // encontrado, então a recarga existia na ficha e não bloqueava nada. Agora a
  // busca conhece as duas assinaturas: o `sourceId` do compêndio e o slug que
  // `fonteSintetica` carimba.
  {
    const slugSintetico = slugSintetizado(definicao);
    const achado = ator.itemTypes?.effect?.find((e) => {
      const nosso = definicao.effectUuid
        ? e.sourceId === definicao.effectUuid
        : (e.system?.slug ?? e.slug) === slugSintetico;
      if (!nosso) return false;
      if (grupoDe(e)) return false;          // já tratado acima
      if (e.isExpired) return false;
      // ACHADO DO TESTE DA 0.5.0: adiantar exatamente 600 s não liberava o
      // Escudo — "faltam 0s" e ainda bloqueado. Na fronteira, o `isExpired` do
      // sistema ainda é falso até o EffectTracker passar. O relógio decide.
      const fim = fimDoEfeito(e);
      // Duração ZERO com expiry de turno ("até o fim do seu turno", FASE 9):
      // o relógio não anda dentro de um turno, então quem decide é o
      // `isExpired` do sistema, que compara a iniciativa (research/11 §4).
      const deTurno = (e.system?.duration?.value ?? 1) === 0;
      if (!deTurno && fim != null && fim <= agora) return false;
      if (definicao.scope !== "per-origin") return true;
      return e.system?.context?.origin?.actor === origemAtor?.uuid;
    });
    if (achado) {
      const nomeOrigem = achado.system?.context?.origin?.actor
        ? fromUuidSync(achado.system.context.origin.actor)?.name ?? null
        : null;
      return {
        tipo: "effect", id: achado.id, nome: achado.name,
        endsAt: fimDoEfeito(achado),
        origens: nomeOrigem ? [nomeOrigem] : [],
        efeito: achado,
      };
    }
  }

  // 3. sem efeito de compêndio: flags, com timestamps absolutos
  const guardados = ator.flags?.[FLAG_SCOPE]?.cooldowns ?? {};
  const registro = guardados[chaveFlag(definicao, origemAtor)];
  if (!registro) return null;
  if (registro.endsAt != null && registro.endsAt <= agora) return null;
  return { tipo: "flag", origens: [], ...registro };
}

function chaveFlag(definicao, origemAtor) {
  return definicao.scope === "per-origin"
    ? `${definicao.id}::${origemAtor?.id ?? "?"}`
    : definicao.id;
}

/** O que está em vigor sobre este ator, com nome e relógio de cada curandeiro. */
export function detalharGrupo(ator, definicao) {
  const efeito = acharEfeitoGrupo(ator, definicao);
  if (!efeito) return [];
  return entradasVivas(grupoDe(efeito), game.time.worldTime);
}

/**
 * Aplica o cooldown.
 *
 * No caminho agrupado, reaplicar pelo mesmo curandeiro SUBSTITUI a entrada dele
 * (a janela reinicia) e não cria uma segunda — foi o que encheu a tela do Will.
 */
export async function aplicarCooldown(portador, definicao, { origem, alvo, item, comeco }) {
  if (!portador) throw new Error("cooldown sem portador");
  const agora = game.time.worldTime;
  const inicio = comeco ?? agora;
  const fim = inicio + (definicao.durationSeconds ?? 0);

  if (ehAgrupado(definicao)) {
    const entrada = {
      origem: origem?.uuid ?? null,
      nome: origem?.name ?? "?",
      startedAt: inicio,
      endsAt: fim,
    };
    const existente = acharEfeitoGrupo(portador, definicao);

    if (existente) {
      const grupo = grupoDe(existente);
      const entradas = [
        ...entradasVivas(grupo, agora).filter((e) => e.origem !== entrada.origem),
        entrada,
      ];
      await aplicarEntradas(portador, existente, grupo.base ?? existente.name, definicao, entradas, agora);
      log.info(`cooldown ${definicao.id}: ${entrada.nome} entrou no grupo de ${portador.name} (${entradas.length} no total)`);
      return { tipo: "grupo", id: existente.id, entradas: entradas.length };
    }

    const fonte = await montarFonte(definicao, { origem, alvo, item, comeco: inicio });
    const base = fonte.name;
    fonte.name = nomeDoGrupo(base, [entrada]);
    foundry.utils.setProperty(fonte, `flags.${FLAG_SCOPE}.grupo`,
      { definicao: definicao.id, base, entradas: [entrada] });
    fonte.system.duration = { ...fonte.system.duration, ...duracaoDe(Math.max(1, fim - agora)) };
    fonte.system.start = { value: agora, initiative: null };

    const [criado] = await portador.createEmbeddedDocuments("Item", [fonte], NOSSO);
    log.info(`cooldown ${definicao.id} aplicado em ${portador.name} por ${entrada.nome}`);
    return { tipo: "grupo", id: criado?.id ?? null, entradas: 1 };
  }

  const fonte = await montarFonte(definicao, { origem, alvo, item, comeco: inicio });
  if (definicao.basis !== "turn") ajustarDuracao(fonte, definicao.durationSeconds);
  const [criado] = await portador.createEmbeddedDocuments("Item", [fonte], NOSSO);
  log.info(`cooldown ${definicao.id} aplicado em ${portador.name}`);
  return { tipo: "effect", id: criado?.id ?? null };
}

/**
 * Aplica o EFEITO da própria ação nos alvos escolhidos.
 *
 * Achado do teste da 0.9.0: *"Os efeitos de shield, no resolve, não estão sendo
 * aplicados"* e *"aparece o alerta do Rousing Splash porém como os PVT não são
 * adicionados, o personagem fica imune sem receber o benefício"*. Os dois são o
 * mesmo buraco: o Pathfinder manda o card ao chat e espera alguém arrastar o
 * efeito. Era o pedido 3 do Will desde o começo — *"aplicar o efeito no alvo"* —
 * e ficou faltando.
 *
 * Nunca aplica em duplicata: se o alvo já está sob o efeito e ele não venceu,
 * essa aplicação é pulada. E devolve QUANTOS foram aplicados, porque quem chama
 * usa esse número para decidir se a imunidade nasce — imunidade sem benefício
 * é o pior dos dois mundos.
 */
export async function aplicarEfeitoDaAcao(spec, alvos, { origem, item = null, valor = null, porOrigem = false, marcas = null } = {}) {
  if (!spec?.effectUuid) return { aplicados: 0, pulados: 0, total: 0 };
  return aplicarUuid(spec.effectUuid, alvos, {
    origem, item, etiqueta: spec.id, nivel: nivelDeConjuracao(item), valor, porOrigem, marcas,
  });
}

/**
 * O RANK EM QUE A MAGIA FOI CONJURADA — e o defeito silencioso que ele conserta.
 *
 * Achado de 1.2.1, e ele estava lá desde a 1.0.0. Os efeitos do Pathfinder que
 * escalam NÃO leem o nível de quem lançou: eles leem o nível DO PRÓPRIO
 * DOCUMENTO DE EFEITO. Três exemplos, direto das regras dos itens:
 *
 *   Spell Effect: Shield        hardness  `5*ceil(@item.level/2)`
 *   Spell Effect: Glass Shield  hardness  ternário 2/4/7/10/12 por @item.level
 *   Spell Effect: Rousing Splash  PV temp `(@item.level)d4`
 *   Spell Effect: Heroism       bônus     +1/+2/+3 por @item.level
 *
 * O módulo criava o efeito a partir do compêndio e NÃO mexia em
 * `system.level.value`, que vem 1 de fábrica. Resultado: o Escudo de uma
 * personagem de nível 10 (rank 5, dureza 15) entrava com **dureza 5**, e o
 * Rousing Splash dava **1d4** de PV temporários em vez de 5d4. Sem erro no
 * console, sem aviso, sem nada — só o número errado na ficha.
 *
 * Só vale para MAGIA. O nível de um feat ou de uma ação é o nível em que ela é
 * aprendida, e carimbá-lo num efeito daria outro número errado.
 */
export function nivelDeConjuracao(item) {
  if (item?.type !== "spell") return null;
  // `rank` é o rank EFETIVO, já heightened — é o que vale para um cantrip, que
  // sobe sozinho com o nível do personagem.
  const r = item.rank ?? item.system?.location?.heightenedLevel ?? item.system?.level?.value ?? null;
  return Number.isFinite(r) && r > 0 ? r : null;
}

/**
 * Aplica UM documento do compêndio (efeito ou condição) numa lista de atores.
 *
 * Generalizado na 1.2.0 a partir de `aplicarEfeitoDaAcao`. As manobras de
 * combate precisam de três coisas que a versão anterior não fazia:
 *
 *   - **condição com VALOR** (`assustado 2` × `assustado 1`). No Pathfinder,
 *     `frightened` é uma condição com valor, e o mesmo documento serve para os
 *     dois graus — muda só `system.value.value`.
 *   - **pré-escolha de `ChoiceSet`**. O `Effect: Bon Mot` é UM item para os três
 *     resultados: um `ChoiceSet` decide −3 ou −2 a partir do grau de sucesso.
 *     Criado fora do contexto da rolagem, o predicado não resolve e o jogador
 *     leva um pop-up perguntando o que ele acabou de rolar. Escrever a escolha
 *     em `flags.pf2e.rulesSelections` antes de criar mata o pop-up.
 *   - **aplicar em quem AGIU**. Três das seis manobras punem o próprio autor na
 *     falha crítica. Quem chama decide o destino; esta função só escreve.
 *
 * `repetir: true` existe para a condição com valor: aplicar `assustado` em quem
 * já está assustado não é duplicata, é atualização. Para efeito comum o padrão
 * continua sendo pular, que foi o que evitou o Escudo em dobro.
 */
export async function aplicarUuid(uuid, alvos, {
  origem, item = null, valor = null, selecoes = null, repetir = false, etiqueta = "?",
  marcas = null, nivel = null, porOrigem = false,
} = {}) {
  if (!uuid) return { aplicados: 0, pulados: 0, total: 0 };
  const doc = await fromUuid(uuid);
  if (!doc) {
    log.warn(`${etiqueta}: documento ${uuid} não encontrado no compêndio`);
    return { aplicados: 0, pulados: 0, total: alvos.length };
  }

  let aplicados = 0, pulados = 0;
  const criados = [];
  for (const ator of alvos) {
    if (!ator) continue;

    const existente = (ator.itemTypes?.effect ?? []).concat(ator.itemTypes?.condition ?? [])
      .find((e) => e.sourceId === uuid && !e.isExpired &&
        // `porOrigem` (FASE 9): duas Maledictions de DOIS Hieromancers no mesmo
        // inimigo não são duplicata — cada uma é de alguém.
        // Efeito SEM origem gravada (arrastado do chat à mão) conta como o mesmo:
        // foi assim que o Hieromancer de teste ficou com duas Blessings (2026-10-22).
        (!porOrigem || !e.system?.context?.origin?.actor || e.system?.context?.origin?.actor === origem?.uuid));

    // Condição com valor já presente: o Pathfinder manda ficar com o MAIOR
    // ("if you would gain a condition you already have, use the higher value").
    if (existente && valor != null && existente.type === "condition") {
      const atual = existente.system?.value?.value ?? 0;
      if (atual >= valor) {
        pulados++;
        log.debug(`${etiqueta}: ${ator.name} já está em ${atual}, que é ≥ ${valor} — mantido`);
        continue;
      }
      try {
        await existente.update({ "system.value.value": valor });
        aplicados++;
        log.info(`${etiqueta}: ${ator.name} subiu de ${atual} para ${valor}`);
      } catch (err) {
        log.error(`${etiqueta}: atualizar valor em ${ator.name}:`, err?.message ?? err);
      }
      continue;
    }

    if (existente && !repetir) { pulados++; continue; }

    const fonte = doc.toObject();
    fonte._id = null;
    fonte.system.context = {
      origin: {
        actor: origem?.uuid ?? null,
        token: origem?.getActiveTokens?.(true, true)?.[0]?.uuid ?? null,
        item: item?.uuid ?? null,
        spellcasting: null,
        rollOptions: [],
      },
      target: { actor: ator.uuid, token: ator.getActiveTokens?.(true, true)?.[0]?.uuid ?? null },
      roll: null,
    };
    if (fonte.system.start !== undefined || fonte.type === "effect") {
      fonte.system.start = {
        value: game.time.worldTime,
        initiative: game.combat?.combatant?.initiative ?? null,
      };
    }
    if (valor != null) {
      // Condição guarda o número em `value`; efeito, no contador do `badge`
      // (Harvest of Dread: o valor de frightened entra na fórmula dos PV temp).
      if (fonte.type === "effect" && fonte.system?.badge) {
        fonte.system.badge = { ...fonte.system.badge, value: valor };
      } else {
        foundry.utils.setProperty(fonte, "system.value.value", valor);
      }
    }
    // O rank da conjuração. Ver `nivelDeConjuracao`: sem isto, todo efeito que
    // escala entra como rank 1, em silêncio.
    if (nivel != null && fonte.system?.level) fonte.system.level.value = nivel;
    // `marcas` grava flags NOSSAS no documento criado. É como o agarre lembra
    // quem agarrou: a condição `grabbed` do Pathfinder não tem campo para isso
    // (o `references.parent` dela guarda só um id de item do MESMO ator), então
    // sem esta marca não há como saber de quem é o agarre — e sem isso a regra
    // "se você já tinha o alvo agarrado, ele se solta" é inimplementável.
    if (marcas) foundry.utils.setProperty(fonte, `flags.${FLAG_SCOPE}`, marcas);
    if (selecoes) {
      for (const [chave, escolha] of Object.entries(selecoes)) {
        foundry.utils.setProperty(fonte, `flags.pf2e.rulesSelections.${chave}`, escolha);
      }
    }

    try {
      const [criado] = await ator.createEmbeddedDocuments("Item", [fonte]);
      if (criado) {
        aplicados++;
        criados.push({ atorUuid: ator.uuid, itemId: criado.id, nome: criado.name });
        log.info(`${etiqueta}: "${criado.name}" aplicado em ${ator.name}` +
                 (valor != null ? ` (valor ${valor})` : ""));
      } else {
        log.info(`${etiqueta}: "${doc.name}" RECUSADO em ${ator.name} (bloqueio ou imunidade)`);
      }
    } catch (err) {
      log.error(`${etiqueta}: aplicar "${doc.name}" em ${ator.name}:`, err?.message ?? err);
    }
  }
  return { aplicados, pulados, total: alvos.length, criados };
}

/** Grava a lista de entradas, o nome e a duração do efeito agrupado. */
async function aplicarEntradas(portador, efeito, base, definicao, entradas, agora) {
  if (!entradas.length) {
    await portador.deleteEmbeddedDocuments("Item", [efeito.id], NOSSO);
    return null;
  }
  const maior = entradas.reduce((m, e) => Math.max(m, e.endsAt ?? 0), 0);
  await portador.updateEmbeddedDocuments("Item", [{
    _id: efeito.id,
    name: nomeDoGrupo(base, entradas),
    [`flags.${FLAG_SCOPE}.grupo`]: { definicao: definicao.id, base, entradas },
    "system.start.value": agora,
    "system.duration.value": duracaoDe(Math.max(1, maior - agora)).value,
    "system.duration.unit": duracaoDe(Math.max(1, maior - agora)).unit,
  }], NOSSO);
  return entradas.length;
}

/**
 * Efeito construído do zero, para as imunidades que o sistema NÃO publica.
 *
 * Achado do teste da 0.9.0, nas palavras do Will: *"Ícone de Glass Shield não
 * aparece nas imunidades."* Estava certo, e a causa era uma decisão minha: sem
 * efeito no compêndio, eu guardava em flags — invisível no painel de efeitos,
 * e portanto inútil na hora de jogar. Uma imunidade que ninguém vê não avisa
 * ninguém.
 *
 * Agora toda imunidade vira efeito de verdade. As que o sistema publica usam o
 * documento dele; as outras usam este, com o nome e o ícone declarados no JSON.
 * De quebra, elas passam a ser agrupáveis, removíveis pelo pop-up e expiradas
 * pelo `EffectTracker` como qualquer outra.
 */
/**
 * O slug que identifica um efeito sintético nosso na ficha. Uma função só, para
 * `fonteSintetica` e `procurarCooldown` nunca discordarem — foi exatamente a
 * discordância entre as duas que produziu a regressão da 1.0.0.
 */
export function slugSintetizado(definicao) {
  return `trovador-${definicao.id}`;
}

/**
 * O ícone do efeito sintético, sem adivinhação.
 *
 * Achado do log da 1.0.0: `Invalid Asset icons/magic/water/water-hand-bubbles.webp`,
 * e mais alguns 404. Eu tinha ESCRITO caminhos de ícone de cabeça, sem ter como
 * conferir o que a instalação do Will realmente tem. Três camadas agora, em
 * ordem de confiança:
 *
 *   1. `img` — arte NOSSA, declarada no JSON, e só se a auditoria do `ready`
 *      confirmou que ela existe nesta instalação.
 *   2. `imgFrom` — o ícone vem de um documento do compêndio do próprio sistema.
 *   3. o ÍTEM QUE FOI USADO. Se a recarga nasceu da Explosão Revigorante da
 *      Alisha, o ícone é o da magia na ficha dela. Não pode dar errado: o item
 *      existe, está carregado, e é o desenho que o jogador já associa àquilo.
 *   4. `icons/svg/aura.svg` — do núcleo do Foundry desde sempre.
 *
 * A ORDEM MUDOU NA 1.4.5, e a inversão é o ponto. O `img` era o terceiro, o
 * que significava que o item usado sempre ganhava dele — e aí a imunidade ao
 * Escudo ficava com o ícone do Escudo. No HUD da token, "a magia está ativa" e
 * "a magia está em recarga" apareciam com o MESMO desenho, e quem olhava não
 * tinha como saber se tinha ganhado ou perdido alguma coisa. Era o defeito que
 * as artes próprias vieram consertar, e mantê-lo em terceiro lugar as deixaria
 * no disco sem nunca aparecer. Declarar um `img` é uma escolha deliberada de
 * quem escreveu a definição; herdar do item é o que se faz na falta dela.
 */
const ICONE_RESERVA = "modules/trovador-assistant/assets/reserva.webp";
const iconesRuins = new Set();

async function iconeDe(definicao, item) {
  if (definicao.img && !iconesRuins.has(definicao.img)) return definicao.img;
  if (definicao.imgFrom) {
    try {
      const doc = await fromUuid(definicao.imgFrom);
      if (doc?.img) return doc.img;
      log.warn(`imgFrom de ${definicao.id} não resolveu: ${definicao.imgFrom}`);
    } catch (err) {
      log.warn(`imgFrom de ${definicao.id} falhou:`, err?.message ?? err);
    }
  }
  if (item?.img) return item.img;
  return ICONE_RESERVA;
}

/**
 * Confere, uma vez no `ready`, quais dos ícones declarados existem mesmo.
 * O que não existir entra na lista negra e nunca mais é escrito num efeito —
 * em vez de o Foundry cuspir "Invalid Asset" a cada aplicação.
 */
export async function auditarIcones(definicoes) {
  const caminhos = [...new Set(Object.values(definicoes ?? {})
    .map((d) => d?.img).filter((c) => typeof c === "string" && c))];
  if (!caminhos.length) return [];

  const existe = async (caminho) => {
    try {
      if (typeof foundry.utils.srcExists === "function") return await foundry.utils.srcExists(caminho);
    } catch { /* tenta o HEAD */ }
    try {
      const r = await foundry.utils.fetchWithTimeout(caminho, { method: "HEAD" }, { timeoutMs: 4000 });
      return r?.ok === true;
    } catch { return false; }
  };

  const ruins = [];
  for (const caminho of caminhos) {
    if (!(await existe(caminho))) { iconesRuins.add(caminho); ruins.push(caminho); }
  }
  if (ruins.length) {
    log.warn(`${ruins.length} ícone(s) declarado(s) em cooldowns.json não existem nesta instalação ` +
             `e foram trocados por "${ICONE_RESERVA}":`, ruins);
  } else {
    log.debug(`${caminhos.length} ícone(s) de cooldown conferidos — todos existem`);
  }
  return ruins;
}

async function fonteSintetica(definicao, comeco, item = null) {
  const nome = rotulo(definicao.label, definicao.id);
  const d = duracaoDe(Math.max(1, definicao.durationSeconds ?? 60));
  return {
    name: nome,
    type: "effect",
    img: await iconeDe(definicao, item),
    system: {
      description: { value: `<p>${definicao.regra ?? nome}</p>` },
      duration: definicao.basis === "turn"
        ? { value: 0, unit: "rounds", expiry: "turn-end", sustained: false }
        : { value: d.value, unit: d.unit, expiry: "turn-start", sustained: false },
      start: { value: comeco, initiative: null },
      tokenIcon: { show: true },
      unidentified: false,
      traits: { value: [], rarity: "common" },
      level: { value: 1 },
      slug: slugSintetizado(definicao),
    },
  };
}

/**
 * Monta o documento do efeito a partir do compêndio, com o `system.context`
 * completo — é ele que torna o escopo per-origin possível: sem
 * `context.origin.actor` gravado não há como distinguir "imune ao Battle
 * Medicine DELE" de "imune ao de qualquer um".
 */
async function montarFonte(definicao, { origem, alvo, item, comeco }) {
  let fonte;
  if (definicao.effectUuid) {
    const doc = await fromUuid(definicao.effectUuid);
    if (!doc) throw new Error(`efeito ${definicao.effectUuid} não encontrado no compêndio`);
    fonte = doc.toObject();
  } else {
    fonte = await fonteSintetica(definicao, comeco ?? game.time.worldTime, item);
  }
  fonte._id = null;

  // A ARTE DECLARADA VALE PARA OS DOIS CAMINHOS.
  //
  // Achado na mesa, 1.4.5 recém-instalada: as artes só apareciam nos efeitos
  // SINTETIZADOS. As três recargas que têm `effectUuid` — Tratar Ferimentos,
  // Medicina de Batalha, Escudo — vêm prontas do compêndio e nunca passam pelo
  // `iconeDe`, então continuavam com o ícone do sistema. A imunidade ao Tratar
  // Ferimentos ficava com o desenho do saco de dormir, que é o ícone da própria
  // ação — exatamente a confusão que as artes vieram desfazer, só que na outra
  // metade do problema.
  //
  // O que se copia do compêndio é uma CÓPIA que vai para a ficha; trocar o
  // ícone dela não toca no compêndio. E a regra é a mesma da fila do `iconeDe`:
  // declarar um `img` é escolha deliberada de quem escreveu a definição.
  if (definicao.img && !iconesRuins.has(definicao.img)) fonte.img = definicao.img;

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
  // `basis: "turn"` — "um por turno". A iniciativa do combatente atual é o que
  // o sistema compara para saber que o turno acabou (research/11 §4).
  if (definicao.basis === "turn") {
    fonte.system.start = { value: game.time.worldTime, initiative: game.combat?.combatant?.initiative ?? null };
  }
  return fonte;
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

/**
 * Remove. Sem `origens`, remove o que couber ao escopo: a entrada do curandeiro
 * informado (per-origin) ou o grupo inteiro (global).
 */
export async function limparCooldown(portador, definicao, origemAtor, { origens = null } = {}) {
  if (!portador) return null;
  const agora = game.time.worldTime;

  if (ehAgrupado(definicao)) {
    const efeito = acharEfeitoGrupo(portador, definicao);
    if (efeito) {
      const grupo = grupoDe(efeito);
      const vivas = entradasVivas(grupo, agora);
      const alvos = origens
        ?? (definicao.scope === "per-origin" && origemAtor ? [origemAtor.uuid] : vivas.map((e) => e.origem));
      const removidas = vivas.filter((e) => alvos.includes(e.origem));
      if (!removidas.length) return null;
      const restantes = vivas.filter((e) => !alvos.includes(e.origem));
      await aplicarEntradas(portador, efeito, grupo.base ?? efeito.name, definicao, restantes, agora);
      log.info(`cooldown ${definicao.id}: removidas ${removidas.length} entrada(s) de ${portador.name}`);
      return { tipo: "grupo", id: efeito.id, removidas: removidas.map((e) => e.nome), restantes: restantes.length };
    }
  }

  const achado = procurarCooldown(portador, definicao, origemAtor);
  if (!achado) return null;
  if (achado.tipo === "effect") {
    await portador.deleteEmbeddedDocuments("Item", [achado.id], NOSSO);
  } else if (achado.tipo === "flag") {
    // Sintaxe moderna de apagamento: o `-=chave` legado cospe aviso de
    // depreciação a cada escrita no Foundry 14 e some na 15.
    await portador.update({
      [`flags.${FLAG_SCOPE}.cooldowns`]: { [chaveFlag(definicao, origemAtor)]: apagar() },
    });
  }
  log.info(`cooldown ${definicao.id} removido de ${portador.name}`);
  return achado;
}

/** O ator tem este feat? Usado pelas condições `feat:` e `target-feat:`. */
export function temFeat(ator, slug) {
  if (!ator || !slug) return false;
  try {
    return ator.itemTypes?.feat?.some((f) => slugDoItem(f) === slug) ?? false;
  } catch { return false; }
}

/** Imunidade nativa do sistema (IWR), consultada antes de tentar aplicar. */
/**
 * Imunidade aos TRAÇOS de uma ação — e por que `isImmuneTo` não serve aqui.
 *
 * Um esqueleto é imune a `mental`. Desmoralizar tem os traços mental, emotion
 * e fear. Pela regra impressa, Desmoralizar não faz nada nele. O sistema, no
 * entanto, respondia que ele NÃO era imune, e o painel oferecia a ação — foi o
 * que a mesa viu em 28/09, com o Skeleton Guard listado como alvo elegível.
 *
 * O motivo está na forma da imunidade do PF2e. Ela é um predicado:
 *
 *     or: [ "damage:type:mental",
 *           { and: ["item:type:effect", "item:trait:mental"] } ]
 *
 * Ou seja: o sistema bloqueia DANO mental e EFEITOS com o traço mental. Uma
 * condição solta — Frightened — não carrega traço nenhum (conferido na mesa:
 * `traits: []`), então `isImmuneTo(condição)` responde `false` e está, do ponto
 * de vista dele, certo: o traço mora na AÇÃO, e a ação não é um item que o
 * sistema veja chegando. É lacuna real do PF2e, não engano nosso.
 *
 * O que fazemos é perguntar o que a ação perguntaria se fosse um efeito:
 * montamos as opções de rolagem que ela teria (`item:type:effect` mais um
 * `item:trait:` por traço) e deixamos o predicado do próprio sistema decidir.
 * Quem responde continua sendo o PF2e — nós só entregamos a pergunta na forma
 * que ele entende.
 */
export function imuneAosTracos(ator, tracos = []) {
  if (!ator || !tracos?.length) return [];
  const opcoes = ["item:type:effect", ...tracos.map((x) => `item:trait:${x}`)];
  const imunidades = ator.attributes?.immunities ?? ator.system?.attributes?.immunities ?? [];
  try {
    return imunidades.filter((i) => i?.test?.(opcoes)).map((i) => i.label ?? i.type);
  } catch { return []; }
}

export function imuneA(ator, efeitoOuSlug) {
  try { return ator?.isImmuneTo?.(efeitoOuSlug) ?? false; }
  catch { return false; }
}

/** Este efeito é um grupo do módulo? Usado pelo menu de contexto do painel. */
export function efeitoAgrupado(efeito) {
  const g = grupoDe(efeito);
  return g ? { ...g, entradas: entradasVivas(g, game.time.worldTime) } : null;
}
