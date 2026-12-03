/**
 * Adaptador do Pathfinder 2e.
 *
 * FASE 1: inerte. Só se identifica e registra o diagnóstico de ambiente.
 * O que cada fase acrescenta está marcado com TODO(FASE n).
 */

import { SystemAdapter } from "../../core/SystemAdapter.js";
import { avaliar } from "../../core/condicoes.js";
import { log, t, setting, SETTINGS } from "../../core/constants.js";
import { medir, temLinhaDeEfeito } from "./distance.js";
import { membros, tokensDe, universo, ehAliado, ehDisposto, reachDesarmado, alcanceDeManobra,
         partyDe, tokenDaParty, membrosDaPartyDe } from "./party.js";
import { alimentosDe as _alimentosDe, consumir as _consumir, declararAlimentado as _declararAlimentado,
         marcarSemComer as _marcarSemComer, estadoDeComida as _estadoDeComida } from "./comida.js";
import { procurarCooldown, aplicarCooldown, limparCooldown, temFeat, imuneA, imuneAosTracos,
         detalharGrupo, efeitoAgrupado, aplicarUuid } from "./effects.js";
import { registrarVigias, dispararShieldBlock, temCantripShieldAtivo, escudoAtivo } from "./reactions.js";
import { possuiAcao, temMagia, temItemFisico, temQualquerItem, slugDoItem } from "./actions.js";
import { registrarBloqueios } from "./enforcement.js";
import { resolverAcao, sondar, itemDaAcao, registrarExclusivo, usoPeloAssistente } from "./resolve.js";
import { registrarCuraAutomatica } from "./healing.js";
import { registrarAplicacaoPorGrau } from "./outcomes.js";
import { registrarAgarre, agarresNaCena } from "./grapple.js";
import { registrarCobertura, coberturaDisponivel, removerCobertura, coberturaAtual } from "./cover.js";
import { ehCompanheiro, companheirosVisiveis, companheiroDe, marcarCompanheiro,
         panoramaDoCompanheiro, acionarApoiar } from "./companions.js";
import { vinculosDe, vincular, desvincular, candidatosAVinculo, PAPEIS, vinculoComPapel } from "./bonds.js";
import { registrarMontaria, montar, desmontar, panoramaMontaria, parDe,
         perguntarQuem, rolarSalvaguarda, repararOcultacao,
         MODO_EIDOLON } from "./mounted.js";
import { SocketBridge } from "../../core/SocketBridge.js";
import { temEfeitoDaOrigem, mesmaDeidade, temTraco, valorDeCondicao, removerDaOrigem,
         registrarFimDeEfeito } from "./origem.js";
import { efeitosDeInstancia, aplicarEfeito, abrirStrike, aplicarGrau, registrarInstancias } from "./instancias.js";
import { CooldownRegistry } from "../../core/CooldownRegistry.js";

export class PF2eAdapter extends SystemAdapter {
  static get systemId() { return "pf2e"; }

  /**
   * Arranque do adaptador — com CADA ETAPA ISOLADA.
   *
   * Isto não era assim, e a diferença custou uma sessão inteira do Will.
   *
   * Uma linha errada no registro do desvio de dano montado levantou erro; o
   * erro subiu por `activate()` inteiro; e tudo que vinha DEPOIS simplesmente
   * não aconteceu — inclusive o `registrarBloqueios`, que é quem faz a
   * imunidade impedir alguma coisa. A mesa jogou uma sessão com as imunidades
   * calculadas e nenhuma delas bloqueando nada, e o único sinal disso foi um
   * `Error thrown in hooked function '' for hook 'setup'` perdido no meio de
   * duzentas linhas de log.
   *
   * Agora cada peça é armada dentro do seu próprio try. Uma que caia avisa alto
   * e as outras seguem — que é o comportamento certo para um módulo com oito
   * subsistemas independentes. O aviso é `error`, não `debug`: peça faltando é
   * coisa que o Mestre precisa ver.
   */
  activate() {
    log.info(`PF2e ${game.system.version} sobre Foundry ${game.version}`);

    const etapas = [
      ["avisos do sistema", () => this.#avisarSettingsDoSistema()],
      ["reações (Shield Block)", () => this.registerReactionWatchers()],
      ["cura automática", () => registrarCuraAutomatica()],
      ["graus de sucesso", () => registrarAplicacaoPorGrau()],
      ["agarre", () => registrarAgarre()],
      ["cobertura", () => registrarCobertura()],
      ["montaria", () => registrarMontaria()],
      ["reparo de ocultação", () => repararOcultacao()],
      ["bloqueio de imunidades", () => registrarBloqueios(this)],
      ["efeito exclusivo por origem", () => registrarExclusivo()],
      ["instâncias sustentáveis", () => registrarInstancias()],
    ];

    const caidas = [];
    for (const [nome, arma] of etapas) {
      try { arma(); }
      catch (err) {
        caidas.push(nome);
        log.error(`peça "${nome}" NÃO subiu:`, err?.message ?? err, err);
      }
    }

    if (caidas.length) {
      log.error(`${caidas.length} de ${etapas.length} peças não subiram: ${caidas.join(", ")}. ` +
                `O resto do módulo continua funcionando.`);
      ui.notifications?.error(t("Module.PartsFailed", { n: caidas.length, quais: caidas.join(", ") }));
    } else {
      log.debug(`${etapas.length} peças armadas`);
    }
  }

  /**
   * As duas settings do sistema das quais este módulo depende. Medidas na
   * FASE 0; se alguém desligar, o comportamento fica errado de um jeito difícil
   * de diagnosticar — então avisamos alto.
   */
  #avisarSettingsDoSistema() {
    const remove = game.pf2e?.settings?.automation?.removeEffects;
    const iwr = game.pf2e?.settings?.iwr;
    if (remove !== true) {
      log.warn("pf2e.automation.removeExpiredEffects está DESLIGADA — efeitos vencidos vão ficar pendurados nos atores");
    }
    if (iwr !== true) {
      log.warn("pf2e.automation.iwr está DESLIGADA — o sistema não vai bloquear aplicações por imunidade");
    }
    if (CONFIG.time.roundTime !== 6) {
      log.warn(`CONFIG.time.roundTime = ${CONFIG.time.roundTime} (esperado 6) — rodadas não vão avançar o relógio`);
    }
  }

  /**
   * CORREÇÃO DE A17 (confirmada na FASE 0).
   *
   * O PF2e só expira efeitos por tempo quando NÃO há encontro ativo e iniciado:
   *
   *   Hooks.on("updateWorldTime", async (_total, diff) => {
   *     if (!game.combat?.started) game.pf2e.effectTracker.refresh({ resetItemData: true });
   *
   * Em combate, quem expira é a mudança de turno. Então adiantar 10 minutos ou
   * 1 hora no relógio durante um encontro não encerra nada — que é exatamente o
   * caso do Treat Wounds resolvido entre rodadas.
   *
   * A guarda `|dt| <= roundTime` NÃO é opcional: o sistema pula o refresh em
   * combate de propósito, porque na fronteira exata (`remaining === 0`) a
   * expiração depende da iniciativa do combatente do turno. Um avanço de rodada
   * cai nessa fronteira e não deve ser tocado; saltos de minutos ou horas estão
   * muito além dela.
   *
   * Ligado ao TimeService na FASE 2: é o primeiro gancho chamado a cada
   * mudança de worldTime, e só no GM eleito.
   */
  async onWorldTimeChange(_worldTime, dt) {
    if (!setting(SETTINGS.REFRESH_EFFECTS_DURING_COMBAT, true)) return;
    if (!game.combat?.started) return;                   // o sistema já cuidou
    if (Math.abs(dt) <= CONFIG.time.roundTime) return;   // avanço de rodada: não tocar
    log.debug(`A17: refresh forçado do effectTracker (dt=${dt}, combate iniciado)`);
    await game.pf2e?.effectTracker?.refresh({ resetItemData: true });
  }

  /**
   * Calendário NÃO é assunto de sistema — um mundo 5e pode rodar o mesmo fork.
   * A cascata (EionDayNight → Seasons & Stars → Simple Calendar → nativo) vive
   * em `core/calendars.js`. Este método fica como ponto de extensão, caso algum
   * sistema queira uma data própria; o PF2e não quer.
   */

  // --- alvos (FASE 3) -------------------------------------------------------

  getUniverse(origemToken) { return universo(origemToken); }
  getPartyMembers() { return membros(); }
  getTokensFor(ator) { return tokensDe(ator); }
  tokensOf(ator) { return tokensDe(ator); }

  // --- modo exploração (token do grupo) -------------------------------------
  /** A party deste ator, se houver. */
  partyOf(ator) { return partyDe(ator); }
  /** O token do grupo na cena atual — a porta de entrada do modo exploração. */
  partyToken(ator) { return tokenDaParty(ator); }
  /** Os companheiros de grupo, que em exploração contam como adjacentes. */
  partyMembers(ator, opcoes) { return membrosDaPartyDe(ator, opcoes); }

  // --- fim de dia: comida -----------------------------------------------------
  alimentosDe(ator) { return _alimentosDe(ator); }
  consumirAlimento(ator, item) { return _consumir(ator, item); }
  declararAlimentado(ator) { return _declararAlimentado(ator); }
  marcarSemComer(ator) { return _marcarSemComer(ator); }
  estadoDeComida(ator) { return _estadoDeComida(ator); }

  getUnarmedReach(token) { return reachDesarmado(token); }
  /** Alcance de uma manobra: o seu, ou o da arma com o trait dela. Ver party.js. */
  getManeuverReach(token, traits) { return alcanceDeManobra(token, traits); }
  isAlly(origemAtor, alvoAtor) { return ehAliado(origemAtor, alvoAtor); }
  isWilling(origemAtor, alvoAtor) { return ehDisposto(origemAtor, alvoAtor); }
  hasLineOfEffect(origemToken, alvoToken) { return temLinhaDeEfeito(origemToken, alvoToken); }

  /** Delega ao helper do sistema; ver o comentário em distance.js. */
  measureDistance(origemToken, alvoToken, opcoes = {}) {
    return medir(origemToken, alvoToken, opcoes);
  }

  /** Roll options do ator, usadas para resolver os `when` do catálogo. */
  getRollOptions(ator, item = null) {
    try {
      const doAtor = ator?.getRollOptions?.() ?? [];
      const doItem = item?.getRollOptions?.("item") ?? [];
      return [...doAtor, ...doItem];
    } catch { return []; }
  }

  /** @returns {"untrained"|"trained"|"expert"|"master"|"legendary"} */
  getProficiencyRank(ator, estatistica) {
    const ranks = ["untrained", "trained", "expert", "master", "legendary"];
    try {
      const r = ator?.getStatistic?.(estatistica)?.rank
             ?? ator?.skills?.[estatistica]?.rank ?? 0;
      return ranks[r] ?? "untrained";
    } catch { return "untrained"; }
  }

  /**
   * A CD do alvo para esta ação — Vontade, Fortitude, Reflexos, CA, perícia.
   *
   * `getStatistic(slug)` é o MESMO caminho que o sistema usa internamente para
   * resolver `difficultyClass` de uma ação (`ActionMacroHelpers`). Usar o dele
   * em vez de cavar `actor.saves.will.dc.value` à mão significa herdar de graça
   * qualquer slug novo que o Pathfinder venha a acrescentar, e devolver `null`
   * limpo num alvo que não é criatura (perigo, veículo) em vez de explodir.
   *
   * Cuidado que vale registrar: `dc.value` é um GETTER COMPUTADO — cada leitura
   * refaz a soma dos modificadores. Barato uma vez por alvo, caro dentro de um
   * laço de desenho. Quem chama lê uma vez e guarda.
   */
  targetDC(ator, slug) {
    if (!ator || !slug) return null;
    try { return ator.getStatistic?.(slug)?.dc?.value ?? null; }
    catch (err) {
      log.debug(`CD "${slug}" de ${ator?.name} não resolveu:`, err?.message ?? err);
      return null;
    }
  }

  // --- efeitos e cooldowns (FASE 4) -----------------------------------------

  hasFeat(ator, slug) { return temFeat(ator, slug); }
  // FASE 9 — estados que dependem de QUEM AGE (ver origem.js).
  hasEffectFromOrigin(alvo, slug, origem) { return temEfeitoDaOrigem(alvo, slug, origem); }
  sameDeity(a, b) { return mesmaDeidade(a, b); }
  hasTrait(ator, traco) { return temTraco(ator, traco); }
  conditionValue(ator, slug) { return valorDeCondicao(ator, slug); }
  removeFromOrigin(uuid, origem, opcoes) { return removerDaOrigem(uuid, origem, opcoes); }
  onEffectEnded(vigiados, aoAcabar) { return registrarFimDeEfeito(vigiados, aoAcabar); }
  // FASE 9b — Sustentar e Destiny (ver instancias.js).
  instanceEffects(origem) { return efeitosDeInstancia(origem); }
  applyEffect(uuid, atores, opcoes) { return aplicarEfeito(uuid, atores, opcoes); }
  openStrike(origem, alvo, opcoes) { return abrirStrike(origem, alvo, opcoes); }
  applyByDegree(ator, specLike, alvos, msg) { return aplicarGrau(ator, specLike, alvos, msg); }
  /** Avalia uma fórmula com os dados de rolagem do ator (`@actor.abilities.cha.mod`). */
  evalFormula(formula, ator) {
    try {
      const dados = ator?.getRollData?.() ?? {};
      const texto = Roll.replaceFormulaData(String(formula), { ...dados, actor: dados.actor ?? ator }, { missing: "0" });
      const n = Roll.safeEval(texto);
      return Number.isFinite(n) ? n : null;
    } catch { return null; }
  }
  /** Só para a etiqueta "na ficha" do painel; o casamento real é FASE 5. */
  hasAction(ator, spec) { return possuiAcao(ator, spec); }
  hasSpell(ator, slug) { return temMagia(ator, slug); }
  hasPhysical(ator, slug) { return temItemFisico(ator, slug); }
  hasAnyItem(ator, slug) { return temQualquerItem(ator, slug); }

  /**
   * Empunha uma arma com este trait?
   *
   * O teste é o MESMO do sistema (`character/helpers.ts`): arma equipada, com o
   * trait no array. Note que o sistema NÃO confere a proficiência treinada que
   * o texto do trait exige — nisto o módulo é mais rigoroso, porque a lista de
   * ações do painel existe justamente para mostrar só o que a personagem pode.
   */
  /**
   * Empunha uma arma com o traço de manobra — e por que NÃO é
   * `hasEquippedWeaponWithTrait`.
   *
   * Os dois parecem a mesma pergunta e têm uma diferença que importa. O traço
   * Parry diz *"if your proficiency with it is trained or better"*, e por isso
   * aquele método recusa arma com que o personagem não é proficiente. Os traços
   * de manobra não dizem nada disso: *"You can use this weapon to Disarm with
   * the Athletics skill even if you don't have a free hand"*, ponto. Reusar o
   * método do Aparar aqui acrescentaria à regra um requisito que ela não tem, e
   * negaria uma manobra legal — o erro oposto ao que esta versão foi consertar.
   */
  hasManeuverWeapon(ator, trait) {
    if (!ator || !trait) return false;
    try {
      return (ator.itemTypes?.weapon ?? []).some(
        (w) => w.isEquipped && (w.system?.traits?.value ?? []).includes(trait));
    } catch { return false; }
  }

  hasEquippedWeaponWithTrait(ator, trait) {
    try {
      return (ator?.itemTypes?.weapon ?? []).some((w) => {
        if (!w.isEquipped) return false;
        if (!(w.system?.traits?.value ?? []).includes(trait)) return false;
        const rank = w.system?.proficient ?? null;      // quando o sistema informa
        if (rank === false) return false;
        return true;
      });
    } catch { return false; }
  }

  // --- cobertura ------------------------------------------------------------
  /** Há cobertura a tomar daqui? Ver cover.js — o sistema não detecta nada disso. */
  coverAvailable(ator) {
    const tk = tokensDe(ator)[0] ?? null;
    return coberturaDisponivel(tk);
  }
  currentCover(ator) { return coberturaAtual(ator); }
  async dropCover(ator) { return removerCobertura(ator, "manual"); }

  // --- companheiros animais -------------------------------------------------
  //
  // O módulo `pf2e-animal-companions` é só compêndio: sem API, sem hooks, sem
  // vínculo companheiro↔dono. Tudo aqui é leitura de dado e escrita nossa.
  isCompanion(ator) { return ehCompanheiro(ator); }
  visibleCompanions() { return companheirosVisiveis(); }
  companionOf(ator) { return companheiroDe(ator); }
  async markCompanion(ator, companheiro) { return marcarCompanheiro(ator, companheiro); }
  companionOverview(ator) { return panoramaDoCompanheiro(ator); }
  async triggerSupport(ator) { return acionarApoiar(ator, { adaptador: this }); }
  /** Ponte genérica para o motor de efeitos, usada pelo Apoiar. */
  async applyUuid(uuid, alvos, opcoes) { return aplicarUuid(uuid, alvos, opcoes); }

  // --- vínculos (familiar, companheiro, montaria) ---------------------------
  bonds(ator) { return vinculosDe(ator); }
  bondRoles() { return PAPEIS; }
  bondCandidates(ator) { return candidatosAVinculo(ator); }
  async bind(ator, outro, papel) { return vincular(ator, outro, papel); }
  async unbind(ator, outro) { return desvincular(ator, outro); }
  bondWithRole(ator, ...papeis) { return vinculoComPapel(ator, ...papeis); }

  // --- montaria -------------------------------------------------------------
  mountedOverview(ator) { return panoramaMontaria(ator); }
  mountedPair(ator) { return parDe(ator); }
  async mountUp(cavaleiro, montaria) {
    return SocketBridge.executeAsGM("montaria.montar", {
      cavaleiroUuid: cavaleiro?.uuid, montariaUuid: montaria?.uuid,
    });
  }
  async dismount(ator) {
    return SocketBridge.executeAsGM("montaria.desmontar", { atorUuid: ator?.uuid });
  }
  /**
   * Fundir-se no Eidolon. Os argumentos vão trocados de propósito: quem fica
   * com a token é o eidolon, e o que é escondido é o invocador.
   */
  async meld(invocador, eidolon) {
    return SocketBridge.executeAsGM("montaria.montar", {
      cavaleiroUuid: eidolon?.uuid, montariaUuid: invocador?.uuid, modo: MODO_EIDOLON,
    });
  }
  async askWho(par, opcoes) { return perguntarQuem(par, opcoes); }
  async rollSave(ator, tipo, opcoes) { return rolarSalvaguarda(ator, tipo, opcoes); }

  /**
   * Esta criatura é CURADA por esta energia?
   *
   * `actor.isAffectedBy(tipo)` é a decisão do próprio sistema: true quer dizer
   * "toma dano disso". Curado é o inverso. Usar o método do sistema em vez de
   * ler traits resolve o dhampir de graça — ele é vivo, `modeOfBeing` devolve
   * "living", e ainda assim é curado por void. Quem sabe disso é o
   * `system.attributes.hp.negativeHealing`, que o `isAffectedBy` consulta.
   */
  isHealedBy(ator, tipoDeEnergia) {
    try {
      if (typeof ator?.isAffectedBy === "function") return !ator.isAffectedBy(tipoDeEnergia);
      const porVoid = ator?.system?.attributes?.hp?.negativeHealing === true;
      return tipoDeEnergia === "void" ? porVoid : !porVoid;
    } catch { return true; }
  }
  isImmuneTo(ator, efeitoOuSlug) { return imuneA(ator, efeitoOuSlug); }
  findCooldown(ator, definicao, origemAtor) { return procurarCooldown(ator, definicao, origemAtor); }
  async applyCooldown(portador, definicao, contexto) { return aplicarCooldown(portador, definicao, contexto); }
  async clearCooldown(portador, definicao, origemAtor, opcoes = {}) {
    return limparCooldown(portador, definicao, origemAtor, opcoes);
  }
  /** Curandeiros que hoje seguram esta imunidade sobre este ator. */
  cooldownEntries(ator, definicao) { return detalharGrupo(ator, definicao); }
  /** Este efeito é um grupo do módulo? (menu de contexto do painel de efeitos) */
  groupOf(efeito) { return efeitoAgrupado(efeito); }

  // --- resolução (pedido 2) -------------------------------------------------

  async resolve(ator, spec, alvos, opcoes) { return resolverAcao(ator, spec, alvos, opcoes); }
  /** O Assistant está postando este card (não é uso pela ficha)? */
  /** Slug do item, derivado do nome quando falta (homebrew). */
  itemSlug(item) { return slugDoItem(item); }
  usedByAssistant(ator) { return usoPeloAssistente.has(ator?.id); }
  /** O item da ficha por trás desta ação — usado como fonte de ícone e de contexto. */
  actionItem(ator, spec) { return itemDaAcao(ator, spec?.match); }
  probeResolution(ator, spec) { return sondar(ator, spec); }

  /**
   * Por que este alvo não pode receber a ação agora.
   *
   * É o gancho que o TargetResolver já esperava desde a FASE 3: é ele que faz a
   * lista de alvos dizer "imune a Tratar Ferimentos até 14:20" em vez de só
   * esconder ou mostrar o aliado sem explicação.
   */
  checkApplicability(alvoAtor, spec, origemAtor) {
    for (const id of spec?.cooldowns ?? []) {
      const c = CooldownRegistry.consultar(id, { origem: origemAtor, alvo: alvoAtor, adaptador: this });
      if (c.ativo) return { status: "immune", detalhe: c.detalhe, endsAt: c.endsAt };
    }
    // TAMANHO — e esta ordem é o ponto. O bloco estava depois do portão do
    // Mestre, então o jogador nunca via "grande demais": defeito meu, e do tipo
    // que só aparece com um alvo enorme na cena. Tamanho NÃO é conhecimento
    // oculto. O personagem olha para a Bulette e vê que ela é gigante; recusar
    // a manobra sem dizer por quê seria esconder dele o que os olhos dele já
    // sabem. A imunidade é o contrário, e é por isso que ela fica do outro lado
    // do portão.
    const limite = this.limiteDeTamanho(spec, origemAtor);
    if (Number.isFinite(limite)) {
      const degraus = this.sizeGap(origemAtor, alvoAtor);
      if (degraus > limite) {
        return {
          status: "not-applicable",
          detalhe: t("Target.Reason.TooLarge", { n: degraus, limite }),
          endsAt: null,
        };
      }
    }

    // A partir daqui é IMUNIDADE DA CRIATURA, e ela tem regras próprias.
    //
    // Pedido do Will, e é uma decisão de jogo, não de interface: *"os jogadores
    // não podem ver a imunidade da criatura, essa informação é só para o
    // mestre... é normal eles perderem ação tentando fazer algo em criaturas
    // imunes, os personagens não sabem dessa imunidade"*. O esqueleto não tem
    // placa dizendo que é imune a mental. Descobrir isso custa uma ação, e esse
    // custo é o jogo acontecendo.
    //
    // Então: para quem não é Mestre, nada disso existe. Para o Mestre, o motivo
    // aparece e NÃO bloqueia — ele precisa poder resolver a ação perdida do
    // jogador. As recargas lá em cima seguem bloqueando para todos, porque
    // aquilo o personagem sabe: ele lembra que acabou de tratar aquele ferido.
    if (!game.user?.isGM) return null;

    if (spec?.effectUuid && this.isImmuneTo(alvoAtor, spec.effectUuid)) {
      return { status: "immune", detalhe: null, endsAt: null, bloqueia: false };
    }
    // Imunidade pelos TRAÇOS da ação: é o que faz Desmoralizar não pegar num
    // esqueleto. Ver o comentário longo em `imuneAosTracos`.
    const porTraco = imuneAosTracos(alvoAtor, spec?.traits ?? []);
    if (porTraco.length) {
      return {
        status: "immune",
        detalhe: t("Target.Reason.ImmuneTrait", { traco: porTraco.join(", ") }),
        endsAt: null,
        bloqueia: false,
      };
    }
    return null;
  }

  /**
   * TUDO que está pegando neste personagem agora — não só o que o módulo pôs.
   *
   * Pedido do Will: *"In effect Now deveria mostrar, além dos efeitos do
   * assistant, todos os efeitos sob o personagem"*. E ele tem razão por um
   * motivo que vai além da conveniência: o painel decide o que oferecer com
   * base no estado do personagem, e mostrar só metade desse estado convida a
   * decidir errado. Quem está Frightened 2 e Prone precisa ver as duas coisas
   * no mesmo lugar em que escolhe a ação.
   *
   * Efeitos E condições, porque no Pathfinder são tipos de item diferentes e a
   * mesa não faz essa distinção: Assustado e Escudo Erguido são, para quem
   * joga, "coisas que estão pegando em mim".
   */
  activeEffects(ator) {
    if (!ator) return [];
    const marcar = (item, tipo) => {
      const restante = item.remainingDuration ?? null;
      const segundos = restante && Number.isFinite(restante.remaining) ? restante.remaining : null;
      return {
        id: item.id,
        tipo,
        nome: item.name,
        img: item.img,
        // O "selo" é o número que a condição carrega: Assustado 2, Ferimento 3.
        selo: item.badge?.value ?? item.system?.value?.value ?? null,
        // `null` aqui quer dizer "sem prazo", que é diferente de "acabou".
        segundos,
        ilimitado: item.system?.duration?.unit === "unlimited",
        expirado: restante?.expired === true,
        doModulo: !!item.flags?.["trovador-assistant"],
      };
    };
    const efeitos = (ator.itemTypes?.effect ?? []).map((e) => marcar(e, "effect"));
    const condicoes = (ator.itemTypes?.condition ?? []).map((c) => marcar(c, "condition"));
    return [...condicoes, ...efeitos]
      .filter((x) => !x.expirado)
      .sort((a, b) => a.nome.localeCompare(b.nome));
  }

  /** Mãos livres agora. O PF2e já mantém a conta; não há por que refazê-la. */
  freeHands(ator) {
    const n = ator?.system?.attributes?.handsFree ?? ator?.handsFree;
    return Number.isFinite(n) ? n : 1;
  }

  /**
   * Diferença de tamanho entre alvo e origem, em degraus da escada do sistema.
   *
   * Positivo = o alvo é maior. As cinco manobras dizem *"The target can't be
   * more than one size larger than you"*, e a mesa de 28/09 ofereceu Derrubar
   * contra uma Bulette `huge` a partir de uma personagem `med` — dois degraus,
   * ilegal pela regra impressa, elegível no painel.
   */
  sizeGap(origemAtor, alvoAtor) {
    const escada = Object.keys(CONFIG.PF2E?.actorSizes ?? {});
    const ordem = escada.length ? escada : ["tiny", "sm", "med", "lg", "huge", "grg"];
    const pos = (a) => ordem.indexOf(a?.size ?? a?.system?.traits?.size?.value ?? "med");
    const i = pos(origemAtor), j = pos(alvoAtor);
    return (i < 0 || j < 0) ? 0 : j - i;
  }

  /**
   * Quantos degraus de tamanho acima esta ação alcança, para ESTE personagem.
   *
   * O limite impresso é um, e existem exceções que compram mais — o Titan
   * Wrestler, levantado pelo Will, é o caso claro: *"You can attempt to Disarm,
   * Grapple, Reposition, Shove, or Trip creatures up to two sizes larger than
   * you, or up to three sizes larger if you're legendary in Athletics"*.
   * (Conferi no compêndio: esta edição do feat INCLUI Reposicionar, que a
   * versão anterior não tinha. Foi por isso que fui ler em vez de assumir.)
   *
   * Por isso o limite não é um número no JSON: é um número com exceções
   * declaradas ao lado, avaliadas pelas mesmas condições do resto do catálogo.
   * O próximo feat que mexer nisto entra como dado, não como código — que é a
   * diferença entre uma regra coberta e uma regra chumbada.
   */
  limiteDeTamanho(spec, origemAtor) {
    const base = spec?.targeting?.maxTargetSizeDiff;
    if (!Number.isFinite(base)) return null;
    const ctx = { origem: origemAtor, adaptador: this };
    let melhor = base;
    for (const o of spec?.targeting?.sizeDiffOverrides ?? []) {
      const vale = Array.isArray(o.allOf) ? o.allOf.every((w) => avaliar(w, ctx))
                 : Array.isArray(o.anyOf) ? o.anyOf.some((w) => avaliar(w, ctx))
                 : avaliar(o.when, ctx);
      if (vale && Number.isFinite(o.value)) melhor = Math.max(melhor, o.value);
    }
    return melhor;
  }

  /** Shield Block (pedido 4). Ver o comentário longo em reactions.js. */
  registerReactionWatchers() {
    // A recarga aplicada é a DA MAGIA que bloqueou: Escudo e Glass Shield têm a
    // mesma cláusula e são magias diferentes, então uma não recarrega a outra.
    registrarVigias((ator, spec) => CooldownRegistry.aplicar(spec.reaction.cooldown, {
      origem: ator, alvo: ator, adaptador: this,
    }));
  }

  /** Quem este ator está segurando agora. Vazio na esmagadora maioria das vezes. */
  heldGrapples(ator) {
    if (!ator) return [];
    return agarresNaCena().filter((a) => a.marca.origem === ator.uuid);
  }

  /**
   * Solta os agarres que este ator segura.
   *
   * Não há regra impressa para soltar de propósito — o Release do sistema cobre
   * OBJETOS na mão, não criaturas agarradas, e nem o texto do Agarrar nem o do
   * Release mencionam o outro. É decisão de Mestre. Então isto não é automação
   * de regra: é uma alavanca para a mesa, ao lado das outras do painel.
   */
  async releaseGrapples(ator) {
    return SocketBridge.executeAsGM("grapple.soltar", {
      origemUuid: ator?.uuid ?? null, alvoUuid: null, motivo: "manual",
    });
  }

  async triggerShieldBlock(ator, opcoes) { return dispararShieldBlock(ator, opcoes); }
  hasShieldCantrip(ator) { return temCantripShieldAtivo(ator); }
  activeShield(ator) { return escudoAtivo(ator); }

}
