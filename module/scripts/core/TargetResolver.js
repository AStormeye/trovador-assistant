/**
 * Quem pode ser alvo, quem não pode, e POR QUÊ. Pedido 1 do Will.
 *
 * Decisão de UX que atravessa este arquivo inteiro: **nunca filtrar**. Todo
 * candidato volta na lista, com um estado e um motivo em português. Esconder
 * quem está imune faria o jogador perguntar "cadê o Bighorn?"; mostrar
 * "Bighorn — imune a Tratar Ferimentos por mais 43 min" responde antes da
 * pergunta. Foi o que o Will pediu: *"informar quando eles estão imunes"*.
 *
 * Este arquivo não sabe o que é Pathfinder. Distância, aliança, reach e linha
 * de efeito vêm do adaptador (R3).
 */

import { log, SETTINGS, setting, t, rotulo } from "./constants.js";
import { avaliar, atende } from "./condicoes.js";

/** Fonte de verdade dos estados. A UI e o CSS seguem esta lista. */
export const STATUS = {
  ELEGIVEL: "eligible",
  FORA_DE_ALCANCE: "out-of-range",
  IMUNE: "immune",
  SEM_LINHA: "no-line-of-effect",
  INDISPOSTO: "unwilling",
  NAO_APLICAVEL: "not-applicable",
  JA_AFETADO: "already-affected",
  /**
   * O alvo está no alcance e é aliado, mas esta ação o FERIRIA.
   *
   * Nasceu do Heal e do Harm: uma criatura com void healing é curada por Harm e
   * FERIDA por Heal. Marcar como "inelegível" seria mentira — ela é um alvo
   * perfeitamente legal, só que do outro lado da moeda. O painel precisa dizer
   * isso, porque é exatamente o erro que se comete em mesa com um dhampir no
   * grupo.
   */
  PREJUDICIAL: "harmful",
};

/** Ordem de severidade: o primeiro motivo encontrado é o que aparece. */
const ORDEM = [
  STATUS.NAO_APLICAVEL,
  STATUS.INDISPOSTO,
  STATUS.FORA_DE_ALCANCE,
  STATUS.SEM_LINHA,
  STATUS.PREJUDICIAL,
  STATUS.IMUNE,
  STATUS.JA_AFETADO,
];

/** Valores default de `targeting`, para um spec incompleto não quebrar nada. */
const PADRAO = {
  rangeType: "touch",
  rangeFeet: null,
  allowSelf: true,
  allyOnly: true,
  /**
   * O eixo contrário, aberto na 1.2.0 pelas manobras de combate.
   *
   * Até aqui o módulo só olhava para aliados, porque todo o catálogo era de
   * apoio. Desmoralizar e Empurrar viraram o eixo: o candidato válido é
   * justamente quem NÃO é aliado, e quem age nunca é alvo de si mesmo. São
   * dois interruptores e não um `disposition: "ally"|"enemy"` porque existe
   * ação que não liga para o lado nenhum — e nesse caso os dois ficam
   * desligados e todo mundo aparece.
   */
  enemyOnly: false,
  requiresWilling: false,
  requiresLineOfEffect: false,
  /**
   * `"vitality"` ou `"void"`: por qual energia esta ação CURA. Quem é ferido
   * por essa energia aparece como PREJUDICIAL em vez de elegível. Null = a ação
   * não cura, e a natureza do alvo não importa.
   */
  healingType: null,
  /** Traits de arma que estendem o alcance desta manobra (`rangeType: "maneuver"`). */
  maneuverTraits: [],
  maxTargets: { base: 1, scaling: [] },
};

/**
 * Alcance efetivo em pés.
 *
 * `touch` NÃO é "adjacente" (A11): é o **reach desarmado** de quem age — 5 pés
 * para a maioria, mais para criaturas grandes ou com a trait reach. Tratar como
 * 5 fixo quebraria um ogro aliado curando alguém a 10 pés.
 */
function alcanceEfetivo(spec, origemToken, adaptador) {
  const base = alcanceBase(spec, origemToken, adaptador);
  /**
   * `rangeScaling` — o alcance que um feat aumenta (Far-Reaching Voice: as
   * pronouncements vão de 60 para 90 pés). Mesma forma do `maxTargets.scaling`
   * do Ward Medic: o maior valor cujo `when` casa.
   */
  let n = base;
  for (const regra of spec.rangeScaling ?? []) {
    if ((regra.value ?? 0) > n && avaliarCondicao(regra.when, origemToken?.actor, adaptador)) n = regra.value;
  }
  return n;
}

function alcanceBase(spec, origemToken, adaptador) {
  switch (spec.rangeType) {
    case "self": return 0;
    /**
     * A regra NÃO imprime alcance. É o caso do Comandar um Animal: o texto não
     * diz distância nenhuma, só que a ação é auditiva. Inventar 30 pés seria
     * exatamente o tipo de chute que este módulo não dá — então não há teto, e
     * quem julga a distância é a mesa.
     */
    case "unlimited": return Number.POSITIVE_INFINITY;
    case "touch": return adaptador?.getUnarmedReach?.(origemToken) ?? 5;
    /**
     * MANOBRA. Como `touch`, mas ciente da arma: o trait `trip` (e os gêmeos
     * `shove`, `disarm`, `grapple`) diz que a manobra "uses the weapon's reach
     * (if different from your own)". Uma alabarda derruba a 10 pés. O
     * `ranged-trip` vai mais longe ainda. Ver `alcanceDeManobra`.
     */
    case "maneuver":
      return adaptador?.getManeuverReach?.(origemToken, spec.maneuverTraits ?? [])
          ?? adaptador?.getUnarmedReach?.(origemToken) ?? 5;
    case "ranged":
      return spec.rangeFeet ?? 0;
    case "emanation":
      // Correto por consequência: a medição é borda a borda, e a regra diz que
      // a emanação parte "from each side of your space" — então uma criatura
      // Grande já irradia de mais longe, sem tratamento especial.
      return spec.rangeFeet ?? 0;
    case "burst":
      // APROXIMAÇÃO CONHECIDA: um burst de verdade se origina de um CANTO DE
      // QUADRADO escolhido dentro do alcance, não de quem lança. Aqui ele é
      // tratado como raio a partir da origem, o que basta para saber quem
      // *poderia* ser pego. Área direcional de verdade (burst, cone, line) fica
      // para a FASE 7. Ver research/05_geometria_alcance.md.
      return spec.rangeFeet ?? 0;
    default: return spec.rangeFeet ?? adaptador?.getUnarmedReach?.(origemToken) ?? 5;
  }
}

/**
 * Avalia uma condição `when` do catálogo.
 * A implementação mora em `condicoes.js`; aqui fica só o adaptador de assinatura,
 * porque os testes e as fases anteriores já importavam daqui.
 */
export function avaliarCondicao(when, origemAtor, adaptador, alvoAtor = null) {
  return avaliar(when, { origem: origemAtor, alvo: alvoAtor, adaptador });
}

/**
 * Quantos alvos a ação aceita. O `scaling` cobre o Ward Medic, que trata 2, 4
 * ou 8 alvos conforme a proficiência em Medicine — com UMA rolagem só.
 */
export function maxAlvos(spec, origemAtor, adaptador) {
  const cfg = spec.maxTargets ?? PADRAO.maxTargets;
  // Área que pega todo mundo (a emanação de 30 pés do Heal de 3 ações) não tem
  // teto: quem está dentro, está dentro.
  if (cfg.all === true) return Number.POSITIVE_INFINITY;
  let n = cfg.base ?? 1;
  /**
   * `formula` — o número sai da ficha. Anoint: "equal to your Charisma
   * modifier (minimum 1)" é `max(1, @actor.abilities.cha.mod)`.
   */
  if (cfg.formula) {
    const v = adaptador?.evalFormula?.(cfg.formula, origemAtor);
    if (Number.isFinite(v)) n = Math.max(1, Math.floor(v));
  }
  for (const regra of cfg.scaling ?? []) {
    if ((regra.value ?? 0) > n && avaliarCondicao(regra.when, origemAtor, adaptador)) {
      n = regra.value;
    }
  }
  return n;
}

function motivo(status, dados) {
  switch (status) {
    case STATUS.FORA_DE_ALCANCE:
      return t("Target.Reason.OutOfRange", dados);
    case STATUS.SEM_LINHA:
      return t("Target.Reason.NoLineOfEffect");
    case STATUS.INDISPOSTO:
      return t("Target.Reason.Unwilling");
    case STATUS.IMUNE:
      return dados.detalhe ?? t("Target.Reason.Immune");
    case STATUS.NAO_APLICAVEL:
      return dados.detalhe ?? t("Target.Reason.NotApplicable");
    case STATUS.JA_AFETADO:
      return t("Target.Reason.AlreadyAffected");
    case STATUS.PREJUDICIAL:
      return dados.detalhe ?? t("Target.Reason.Harmful");
    default:
      return null;
  }
}

/**
 * @param {Token} origemToken quem age
 * @param {object} targeting bloco `targeting` de um ActionSpec
 * @param {object} [opcoes]
 * @param {object} [opcoes.adapter] adaptador de sistema (default: o ativo)
 * @param {object} [opcoes.spec] ActionSpec completo, quando houver (FASES 4–5)
 * @returns {{origem, alcance, maxAlvos, candidatos: object[], elegiveis: object[]}}
 */
export function resolver(origemToken, targeting = {}, opcoes = {}) {
  const adaptador = opcoes.adapter
    ?? game.modules.get("trovador-assistant")?.api?.adapter
    ?? null;

  if (!origemToken) throw new Error("TargetResolver: token de origem ausente");
  if (!adaptador) throw new Error("TargetResolver: nenhum adaptador de sistema ativo");

  const spec = { ...PADRAO, ...targeting, maxTargets: { ...PADRAO.maxTargets, ...(targeting.maxTargets ?? {}) } };
  const origemAtor = origemToken.actor;
  const alcance = alcanceEfetivo(spec, origemToken, adaptador);
  const imporAlcance = setting(SETTINGS.ENFORCE_RANGE, true);
  const imporLinha = spec.requiresLineOfEffect && setting(SETTINGS.ENFORCE_LINE_OF_EFFECT, false);

  const candidatos = [];

  for (const token of adaptador.getUniverse?.(origemToken) ?? []) {
    const ator = token.actor;
    if (!ator) continue;

    const ehOrigem = token === origemToken || ator === origemAtor;
    if (ehOrigem && !spec.allowSelf) continue;
    if (spec.rangeType === "self" && !ehOrigem) continue;

    // `allyOnly` e `enemyOnly` filtram DE VERDADE, em vez de marcar como
    // inelegível: um inimigo não é "alvo bloqueado" de um buff em aliados, é
    // alguém que a ação simplesmente não contempla — e o contrário também.
    // Listar o grupo inteiro apagado numa Desmoralização seria ruído.
    if (spec.allyOnly && !ehOrigem && !adaptador.isAlly(origemAtor, ator)) continue;
    if (spec.enemyOnly) {
      // Ninguém desmoraliza a si mesmo. Isto vale mesmo com `allowSelf`, que
      // aqui só existiria por descuido de quem escreveu a entrada do catálogo.
      if (ehOrigem) continue;
      // "Não é meu aliado" e não "é meu inimigo", de propósito: o NEUTRO entra.
      // Pelas regras dá para empurrar, desmoralizar ou agarrar um transeunte
      // que não é aliado nem inimigo de ninguém, e é exatamente o caso em que o
      // Mestre mais precisa do painel. `ehAliado` já devolve falso para neutro.
      if (adaptador.isAlly(origemAtor, ator)) continue;
    }

    const distancia = ehOrigem ? 0 : adaptador.measureDistance(origemToken, token, { reach: alcance });
    const problemas = [];

    if (spec.requiresWilling && !ehOrigem && !adaptador.isWilling?.(origemAtor, ator)) {
      problemas.push(STATUS.INDISPOSTO);
    }
    if (!ehOrigem && Number.isFinite(distancia) && distancia > alcance) {
      problemas.push(STATUS.FORA_DE_ALCANCE);
    }
    if (imporLinha && !ehOrigem && !adaptador.hasLineOfEffect(origemToken, token)) {
      problemas.push(STATUS.SEM_LINHA);
    }

    // Curado ou ferido? Quem decide é o sistema (`isAffectedBy`), não uma lista
    // de traits nossa — e essa escolha importa: um dhampir é VIVO e mesmo assim
    // é curado por void. Olhar o trait "undead" erraria com ele.
    let detalheNatureza = null;
    if (spec.healingType && adaptador.isHealedBy) {
      const cura = adaptador.isHealedBy(ator, spec.healingType);
      if (cura === false) {
        problemas.push(STATUS.PREJUDICIAL);
        detalheNatureza = t(spec.healingType === "vitality"
          ? "Target.Reason.HarmfulVitality" : "Target.Reason.HarmfulVoid");
      }
    }

    // Imunidade e aplicabilidade dependem do ActionSpec completo; o
    // CooldownRegistry entra aqui na FASE 4.
    // `filters` (FASE 9): condições que o ALVO precisa cumprir, lidas do dado.
    // Falhar vira "não se aplica" com o motivo escrito no próprio filtro —
    // "não é Anointed por você", e não um genérico "inelegível".
    let detalheFiltro = null;
    if (spec.filters?.length) {
      const { faltando } = atende(spec.filters, { origem: origemAtor, alvo: ator, adaptador });
      if (faltando.length) {
        problemas.push(STATUS.NAO_APLICAVEL);
        detalheFiltro = rotulo(faltando[0].label, faltando[0].label ?? "");
      }
    }

    const extra = opcoes.spec
      ? (adaptador.checkApplicability?.(ator, opcoes.spec, origemAtor) ?? null)
      : null;
    if (extra?.status) problemas.push(extra.status);

    const status = ORDEM.find((s) => problemas.includes(s)) ?? STATUS.ELEGIVEL;
    // `bloqueia: false` é a saída para um motivo que se INFORMA sem impedir.
    // Nasceu da imunidade da criatura: o Will foi claro — o personagem não sabe
    // que o esqueleto é imune a mental, e perder a ação tentando é jogo. O
    // painel do Mestre escreve o porquê; o botão continua clicável.
    const bloqueado = status === STATUS.FORA_DE_ALCANCE ? imporAlcance
      : (extra?.bloqueia === false && status === extra.status) ? false
      : status !== STATUS.ELEGIVEL;

    candidatos.push({
      token,
      tokenId: token.id,
      actor: ator,
      actorUuid: ator.uuid,
      name: token.name,
      img: token.document?.texture?.src ?? ator.img,
      distance: distancia,
      status,
      /** true quando o estado impede a aplicação (respeita `enforceRange`) */
      blocked: bloqueado,
      reason: motivo(status, {
        distancia: Number.isFinite(distancia) ? distancia : "?",
        alcance,
        unidade: canvas?.grid?.units ?? "ft",
        detalhe: status === STATUS.PREJUDICIAL ? detalheNatureza
          : (status === STATUS.NAO_APLICAVEL && detalheFiltro && extra?.status !== STATUS.NAO_APLICAVEL) ? detalheFiltro
          : extra?.detalhe,
      }),
      cooldownEndsAt: extra?.endsAt ?? null,
      isSelf: ehOrigem,
    });
  }

  // Elegíveis primeiro, depois por distância: a lista já chega na ordem em que
  // o jogador quer ler.
  candidatos.sort((a, b) =>
    (a.blocked === b.blocked ? 0 : a.blocked ? 1 : -1) ||
    (a.distance - b.distance) ||
    a.name.localeCompare(b.name, game.i18n.lang));

  const resultado = {
    origem: origemToken,
    alcance,
    rangeType: spec.rangeType,
    maxAlvos: maxAlvos(spec, origemAtor, adaptador),
    candidatos,
    elegiveis: candidatos.filter((c) => !c.blocked),
  };

  log.debug(`alvos: ${resultado.elegiveis.length}/${candidatos.length} elegíveis, alcance ${alcance}`);
  return resultado;
}

/**
 * MODO EXPLORAÇÃO — resolver alvos sem token individual na cena.
 *
 * Pedido do Will depois do teste de jogo: *"quando estou usando modo de
 * exploração, o grupo não consegue usar o assistant... permitir que os
 * personagens possam ativar o assistant (e considerar os membros da Party todos
 * adjacentes) quando a token da party estiver na cena"*.
 *
 * Em exploração o Pathfinder põe UM token do grupo no mapa regional e recolhe
 * os individuais. Toda a triagem deste arquivo é geométrica — mede distância
 * entre dois tokens — e sem tokens ela não tem o que medir; o painel morria em
 * "este personagem não tem token na cena", justo no momento em que o Tratar
 * Ferimentos é mais usado.
 *
 * A DECISÃO: quem cabe no mesmo token do grupo está adjacente. Distância zero,
 * linha de efeito livre, alcance irrelevante. Não é aproximação preguiçosa — é
 * a leitura fiel da ficção que o token do grupo representa, e é a mesma que a
 * mesa faz quando alguém diz "eu trato o ferimento dele enquanto acampamos".
 *
 * O QUE NÃO MUDA: imunidade, disposição e natureza do alvo continuam valendo
 * inteiras. Um aliado imune ao Tratar Ferimentos continua imune em exploração;
 * um morto-vivo continua sendo ferido por Curar. Só a GEOMETRIA é dispensada.
 */
export function resolverNaParty(origemAtor, membros, targeting = {}, opcoes = {}) {
  const adaptador = opcoes.adapter
    ?? game.modules.get("trovador-assistant")?.api?.adapter
    ?? null;
  if (!origemAtor) throw new Error("TargetResolver: ator de origem ausente");
  if (!adaptador) throw new Error("TargetResolver: nenhum adaptador de sistema ativo");

  const spec = { ...PADRAO, ...targeting, maxTargets: { ...PADRAO.maxTargets, ...(targeting.maxTargets ?? {}) } };
  const candidatos = [];

  for (const ator of membros ?? []) {
    if (!ator) continue;
    const ehOrigem = ator === origemAtor;
    if (ehOrigem && !spec.allowSelf) continue;
    if (spec.rangeType === "self" && !ehOrigem) continue;
    // O eixo inimigo não faz sentido dentro da própria party: uma manobra de
    // combate não tem alvo aqui, e mostrar a lista vazia é a resposta certa.
    if (spec.enemyOnly) continue;
    if (spec.allyOnly && !ehOrigem && !adaptador.isAlly(origemAtor, ator)) continue;

    const problemas = [];
    if (spec.requiresWilling && !ehOrigem && !adaptador.isWilling?.(origemAtor, ator)) {
      problemas.push(STATUS.INDISPOSTO);
    }

    let detalheNatureza = null;
    if (spec.healingType && adaptador.isHealedBy) {
      if (adaptador.isHealedBy(ator, spec.healingType) === false) {
        problemas.push(STATUS.PREJUDICIAL);
        detalheNatureza = t(spec.healingType === "vitality"
          ? "Target.Reason.HarmfulVitality" : "Target.Reason.HarmfulVoid");
      }
    }

    // `filters` (FASE 9): condições que o ALVO precisa cumprir, lidas do dado.
    // Falhar vira "não se aplica" com o motivo escrito no próprio filtro —
    // "não é Anointed por você", e não um genérico "inelegível".
    let detalheFiltro = null;
    if (spec.filters?.length) {
      const { faltando } = atende(spec.filters, { origem: origemAtor, alvo: ator, adaptador });
      if (faltando.length) {
        problemas.push(STATUS.NAO_APLICAVEL);
        detalheFiltro = rotulo(faltando[0].label, faltando[0].label ?? "");
      }
    }

    const extra = opcoes.spec
      ? (adaptador.checkApplicability?.(ator, opcoes.spec, origemAtor) ?? null)
      : null;
    if (extra?.status) problemas.push(extra.status);

    const status = ORDEM.find((s) => problemas.includes(s)) ?? STATUS.ELEGIVEL;
    const token = adaptador.tokensOf?.(ator)?.[0] ?? null;

    candidatos.push({
      token,
      // Sem token individual, o id do ATOR é a chave estável da seleção.
      tokenId: token?.id ?? ator.id,
      actor: ator,
      actorUuid: ator.uuid,
      name: ator.name,
      img: token?.document?.texture?.src ?? ator.img,
      distance: 0,
      status,
      blocked: status !== STATUS.ELEGIVEL,
      reason: motivo(status, { detalhe: status === STATUS.PREJUDICIAL ? detalheNatureza
          : (status === STATUS.NAO_APLICAVEL && detalheFiltro && extra?.status !== STATUS.NAO_APLICAVEL) ? detalheFiltro
          : extra?.detalhe }),
      cooldownEndsAt: extra?.endsAt ?? null,
      isSelf: ehOrigem,
      /** Marca que esta linha veio do token do grupo, não de um token na cena. */
      naParty: true,
    });
  }

  candidatos.sort((a, b) =>
    (a.blocked === b.blocked ? 0 : a.blocked ? 1 : -1) ||
    a.name.localeCompare(b.name, game.i18n.lang));

  log.debug(`alvos (exploração): ${candidatos.filter((c) => !c.blocked).length}/${candidatos.length}`);
  return {
    origem: null,
    alcance: 0,
    rangeType: spec.rangeType,
    exploracao: true,
    maxAlvos: maxAlvos(spec, origemAtor, adaptador),
    candidatos,
    elegiveis: candidatos.filter((c) => !c.blocked),
  };
}

/** Linha única para chat ou log: "Lúmen — 15 ft — imune até 14:20". */
export function descrever(candidato) {
  const partes = [candidato.name];
  if (!candidato.isSelf && Number.isFinite(candidato.distance)) {
    partes.push(`${candidato.distance} ${canvas?.grid?.units ?? "ft"}`);
  }
  if (candidato.reason) partes.push(candidato.reason);
  return partes.join(" — ");
}
