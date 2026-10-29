/**
 * O painel do assistente — o pedido 2 do Will ("abrir a janela de pop-up para
 * resolver o efeito"), construído já na forma definitiva.
 *
 * Ele junta, numa tela só, o que as fases anteriores produziram separadas:
 *
 *   - o CATÁLOGO (FASE 4/5) à esquerda: o que este personagem pode fazer;
 *   - os ALVOS (FASE 3) à direita: quem está no alcance, quem não está e POR QUÊ;
 *   - as IMUNIDADES (FASE 4) em cada linha: "imune a Tratar Ferimentos até 14:20".
 *
 * Decisão de UX herdada do TargetResolver e mantida aqui: **nada é escondido**.
 * Um aliado imune continua na lista, apagado e com o motivo escrito. Esconder
 * faria o jogador perguntar "cadê o Bighorn?"; mostrar responde antes.
 *
 * O botão "Resolver" ACIONA O SISTEMA: o módulo marca os alvos escolhidos e
 * chama o caminho do Pathfinder 2e que resolve aquela ação (ver
 * adapters/pf2e/resolve.js). Ele não rola dados nem calcula cura — isso é do
 * sistema, e refazer seria o erro que a regra R5 existe para impedir. Depois de
 * resolver, as imunidades declaradas pela ação são aplicadas sozinhas.
 */

import { MODULE_ID, log, t, rotulo } from "../core/constants.js";
import { ActionCatalog } from "../core/ActionCatalog.js";
import { CooldownRegistry } from "../core/CooldownRegistry.js";
import { resolver as resolverAlvos, resolverNaParty } from "../core/TargetResolver.js";
import { TimeService } from "../core/TimeService.js";
import { escolherOrigens } from "./ImmunityDialog.js";
import * as Destinos from "../core/Destinos.js";
import * as Sustentar from "../core/Sustentar.js";

const { ApplicationV2 } = foundry.applications.api;
const esc = (v) => foundry.utils.escapeHTML(String(v ?? ""));


/**
 * Duração em forma curta, para caber num tooltip de selo.
 *
 * Não usa o calendário da campanha de propósito: aqui a pergunta é "quanto
 * falta", não "que horas são". Rodadas abaixo de um minuto, porque é assim que
 * a mesa conta em combate.
 */
function duracaoCurta(segundos) {
  if (!Number.isFinite(segundos) || segundos < 0) return "";
  if (segundos < 60) return t("Assist.Rounds", { n: Math.ceil(segundos / 6) });
  if (segundos < 3600) return t("Assist.Minutes", { n: Math.round(segundos / 60) });
  if (segundos < 86400) return t("Assist.Hours", { n: Math.round(segundos / 3600) });
  return t("Assist.Days", { n: Math.round(segundos / 86400) });
}

export class AssistPanel extends ApplicationV2 {
  /** @type {Token} */            #token = null;
  /** @type {string|null} */      #acaoId = null;
  /** @type {Set<string>} */      #selecao = new Set();
  /** @type {boolean} */          #mostrarIndisponiveis = false;
  /** @type {string|null} */      #varianteId = null;
  /** @type {Function|null} */    #voltar = null;
  /**
   * MODO EXPLORAÇÃO. Quando o personagem não tem token na cena mas o grupo tem,
   * `#token` passa a ser o token do GRUPO e este campo guarda quem realmente
   * age. Ver `resolverNaParty` no TargetResolver.
   * @type {Actor|null}
   */
  #atorDaParty = null;

  constructor(token, options = {}) {
    super(options);
    this.#token = token;
    this.#voltar = options.voltar ?? null;
    this.#atorDaParty = options.atorDaParty ?? null;
  }

  /** Redefine para onde o botão "voltar" leva (o painel do Mestre reaproveita a janela). */
  definirVolta(fn) { this.#voltar = fn ?? null; }

  static DEFAULT_OPTIONS = {
    id: "trovador-assist-panel",
    classes: ["trovador-assistant", "ta-assist"],
    tag: "div",
    window: {
      title: "TROVADOR-ASSISTANT.Assist.Button",
      icon: "ta-marca",
      resizable: true,
      contentClasses: ["ta-assist-conteudo"],
    },
    position: { width: 780, height: 580 },
    actions: {
      escolherAcao: AssistPanel.#escolherAcao,
      alternarAlvo: AssistPanel.#alternarAlvo,
      aplicar: AssistPanel.#aplicar,
      limpar: AssistPanel.#limpar,
      shieldBlock: AssistPanel.#shieldBlock,
      soltarAgarre: AssistPanel.#soltarAgarre,
      marcarCompanheiro: AssistPanel.#marcarCompanheiro,
      apoiar: AssistPanel.#apoiar,
      montar: AssistPanel.#montar,
      desmontar: AssistPanel.#desmontar,
      salvaguardaMontada: AssistPanel.#salvaguardaMontada,
      resolver: AssistPanel.#resolver,
      gerirImunidade: AssistPanel.#gerirImunidade,
      alternarIndisponiveis: AssistPanel.#alternarIndisponiveis,
      escolherVariante: AssistPanel.#escolherVariante,
      atualizar: AssistPanel.#atualizar,
      voltar: AssistPanel.#voltarParaLista,
      focar: AssistPanel.#focar,
      sustentar: AssistPanel.#sustentar,
    },
  };

  get token() { return this.#token; }
  /** Quem AGE. Em exploração é o personagem, não o grupo que o token representa. */
  get actor() { return this.#atorDaParty ?? this.#token?.actor ?? null; }
  get naParty() { return this.#atorDaParty !== null; }
  get title() {
    const nome = this.actor?.name ?? this.#token?.name ?? "?";
    return this.naParty ? t("Assist.TitleParty", { nome }) : t("Assist.Title", { nome });
  }

  get #adaptador() { return game.modules.get(MODULE_ID)?.api?.adapter ?? null; }

  /** Troca o token sem abrir outra janela — é assim que o painel do Mestre usa. */
  async trocarToken(token) {
    this.#token = token;
    this.#selecao.clear();
    return this.render({ force: true });
  }

  // --- contexto -------------------------------------------------------------

  async _prepareContext() {
    const adaptador = this.#adaptador;
    const ator = this.actor;

    // Só o que este personagem pode fazer. O Escudo não aparece para quem não
    // tem o cantrip, nem a Medicina de Batalha para quem não tem o feat —
    // pedido do Will, e a lista curta é mais útil que a lista completa.
    const todas = ActionCatalog.paraAtor(ator, adaptador).map(({ spec, ok, faltando }) => ({
      id: spec.id,
      nome: rotulo(spec.label, spec.id),
      ok,
      falta: faltando.map((r) => rotulo(r.label, "")).filter(Boolean).join(" · "),
      selecionada: spec.id === this.#acaoId,
      cooldowns: spec.cooldowns ?? [],
    }));
    const acoes = this.#mostrarIndisponiveis ? todas : todas.filter((a) => a.ok);
    const escondidas = todas.length - acoes.length;

    // Se a ação escolhida saiu da lista (o personagem perdeu o item, por
    // exemplo), a escolha morre junto em vez de ficar resolvendo às cegas.
    if (this.#acaoId && !acoes.some((a) => a.id === this.#acaoId)) {
      this.#acaoId = null;
      this.#selecao.clear();
    }

    const base = this.#acaoId ? ActionCatalog.obter(this.#acaoId) : null;
    const spec = base?.variants?.length ? ActionCatalog.comVariante(base, this.#varianteId) : base;
    if (spec?.varianteAtiva) this.#varianteId = spec.varianteAtiva;

    let alvos = null;
    let erro = null;
    if (spec) {
      try {
        alvos = this.#alvosDe(spec);
      } catch (err) {
        erro = err?.message ?? String(err);
        log.warn("painel: resolução de alvos falhou —", erro);
      }
    }

    // Seleção default: os elegíveis, até o teto. Poupa o clique no caso comum
    // (um alvo só) sem tirar a escolha de quem tem Ward Medic.
    if (alvos && !this.#selecao.size) {
      for (const c of alvos.elegiveis.slice(0, alvos.maxAlvos)) this.#selecao.add(c.tokenId);
    }

    const emVigor = ator && adaptador
      ? CooldownRegistry.panorama(ator, { origem: ator, adaptador })
      : [];

    // A CD de cada alvo, quando a ação rola contra uma defesa dele.
    //
    // Pedido do Will junto com as manobras: *"com o alvo designado eles já tem
    // uma rolagem definida de CD (a CD não deve ser exibida para os jogadores
    // por Default)"*. Então o número é CALCULADO para todos — quem age precisa
    // saber que existe alvo válido — e só o Mestre VÊ. O jogador lê "CD ?", que
    // diz a verdade: há uma CD, e ela não é assunto dele.
    //
    // Lido UMA vez por alvo, aqui: `dc.value` é getter computado, e chamá-lo no
    // desenho seria refazer a soma a cada redesenho do painel.
    const cdSlug = spec?.resolution?.dc ?? null;
    // A CD do jogador não é só escondida no desenho: ela não é CALCULADA.
    // Esconder no HTML deixa o número no contexto do cliente, a um F12 de
    // distância — e um segredo que viaja não é segredo. O Mestre calcula; o
    // jogador recebe um objeto vazio e o desenho escreve "CD ?".
    const cds = {};
    if (cdSlug && alvos && game.user.isGM) {
      for (const c of alvos.candidatos) cds[c.tokenId] = adaptador?.targetDC?.(c.actor, cdSlug) ?? null;
    }

    return {
      token: this.#token,
      ator,
      inerte: !adaptador,
      acoes,
      escondidas,
      mostrarIndisponiveis: this.#mostrarIndisponiveis,
      spec,
      alvos,
      erro,
      emVigor,
      selecao: this.#selecao,
      agora: TimeService.format(),
      temShield: adaptador?.hasShieldCantrip?.(ator) ?? false,
      agarrando: adaptador?.heldGrapples?.(ator) ?? [],
      companheiro: adaptador?.companionOverview?.(ator) ?? { marcado: false },
      temCompanheiros: (adaptador?.visibleCompanions?.() ?? []).length > 0,
      vinculos: adaptador?.bonds?.(ator) ?? [],
      montaria: adaptador?.mountedOverview?.(ator) ?? { montado: false },
      efeitosDoAtor: adaptador?.activeEffects?.(ator) ?? [],
      exploracao: this.naParty,
      nomeDaParty: this.naParty ? (this.#token?.name ?? adaptador?.partyOf?.(ator)?.name ?? "?") : null,
      temVolta: typeof this.#voltar === "function",
      cdSlug,
      cds,
      verCD: game.user.isGM,
      instancias: ator && adaptador ? Sustentar.instanciasDe(ator, adaptador) : [],
    };
  }

  // --- desenho --------------------------------------------------------------

  async _renderHTML(ctx) {
    return [
      `<div class="ta-assist-grade">`,
      this.#colunaAcoes(ctx),
      this.#colunaAlvos(ctx),
      `</div>`,
      this.#rodape(ctx),
    ].join("");
  }

  _replaceHTML(resultado, conteudo) {
    conteudo.innerHTML = resultado;
  }

  #colunaAcoes(ctx) {
    const linhas = ctx.acoes.map((a) => {
      const tag = a.ok ? "" : `<span class="ta-tag" data-tooltip="${esc(a.falta)}">${t("Assist.Missing")}</span>`;
      return `<li class="ta-acao" data-action="escolherAcao" data-acao-id="${esc(a.id)}"` +
             ` data-selecionada="${a.selecionada}" data-possui="${a.ok}"` +
             (a.ok ? "" : ` data-tooltip="${esc(a.falta)}"`) + `>` +
             `<span class="ta-acao-nome">${esc(a.nome)}</span>${tag}</li>`;
    });
    const vazio = `<li class="ta-vazio">${t("Assist.NoActions")}</li>`;
    // O contador existe para a lista curta não parecer defeito: quem não vê o
    // Escudo precisa saber que ele foi escondido, não que sumiu.
    const rodape = ctx.escondidas || ctx.mostrarIndisponiveis
      ? `<li class="ta-alternar" data-action="alternarIndisponiveis">` +
        `<i class="fa-solid ${ctx.mostrarIndisponiveis ? "fa-eye-slash" : "fa-eye"}"></i> ` +
        (ctx.mostrarIndisponiveis ? t("Assist.HideUnavailable") : t("Assist.ShowUnavailable", { n: ctx.escondidas })) +
        `</li>`
      : "";

    // "Nada em vigor" é sobre a SEÇÃO INTEIRA, não sobre as recargas do módulo.
    // Na mesa do Will a linha apareceu com o ícone do Kesh logo abaixo — o
    // painel dizia que nada estava pegando e mostrava, no mesmo fôlego, a prova
    // do contrário. A seção tem duas metades desde a 1.4.3 e só está vazia
    // quando as duas estão.
    const semNada = !ctx.emVigor.length && !(ctx.efeitosDoAtor ?? []).length;
    const vigor = ctx.emVigor.length
      ? ctx.emVigor.map((c) =>
          `<li class="ta-vigor" data-action="gerirImunidade" data-cooldown-id="${esc(c.id)}"` +
          ` data-tooltip="${t("Assist.ManageImmunity")}">${esc(c.detalhe ?? c.id)}</li>`).join("")
      : (semNada ? `<li class="ta-vazio">${t("Assist.NoCooldowns")}</li>` : "");

    // TRÊS SEÇÕES IRMÃS, em ordem alfabética: Actions, Companions, In effect
    // now. A ordem é pedido do Will e tem uma consequência boa: companheiros e
    // montaria deixam de ser uma faixa solta pendurada no topo da coluna e
    // passam a ser uma seção com nome, que a pessoa aprende a procurar.
    return [
      `<aside class="ta-coluna ta-coluna-acoes">`,
      `<h3>${t("Assist.Actions")}</h3>`,
      `<ul class="ta-lista-acoes">${linhas.length ? linhas.join("") : vazio}${rodape}</ul>`,
      `<h3>${t("Assist.Companions")}</h3>`,
      `<div class="ta-lista-companheiros">${this.#secaoCompanheiros(ctx)}</div>`,
      `<h3>${t("Assist.Cooldowns")}</h3>`,
      `<ul class="ta-lista-vigor">${vigor}</ul>`,
      this.#selosDeEfeito(ctx),
      `</aside>`,
    ].join("");
  }

  /**
   * TUDO que está pegando no personagem, em selos, como o HUD da token.
   *
   * O Will pediu isto em uma frase — *"acredito que seja apenas copiando os
   * ícones do hud"* — e ele está certo sobre a forma, mas o motivo é mais forte
   * do que conveniência: a lista de cima decide o que oferecer olhando o estado
   * do personagem, e mostrar metade desse estado convida a decidir errado. As
   * recargas do módulo continuam em texto logo acima, porque nelas se CLICA
   * para gerir a imunidade; estes selos são de leitura.
   */
  #selosDeEfeito(ctx) {
    const lista = ctx.efeitosDoAtor ?? [];
    if (!lista.length) return "";
    const selos = lista.map((e) => {
      const prazo = e.ilimitado ? t("Assist.NoDuration")
        : (Number.isFinite(e.segundos) ? t("Assist.Remaining", { tempo: duracaoCurta(e.segundos) }) : "");
      const dica = [e.nome, e.selo != null ? String(e.selo) : "", prazo].filter(Boolean).join(" · ");
      return `<li class="ta-selo-efeito" data-tipo="${esc(e.tipo)}"` +
        ` data-do-modulo="${e.doModulo}" data-tooltip="${esc(dica)}">` +
        `<img src="${esc(e.img)}" alt="${esc(e.nome)}">` +
        (e.selo != null ? `<span class="ta-selo-valor">${esc(e.selo)}</span>` : "") +
        `</li>`;
    }).join("");
    return `<ul class="ta-selos">${selos}</ul>`;
  }

  /**
   * A faixa do companheiro animal.
   *
   * Desenho do Will: *"o apoiar é basicamente 'ativar' a habilidade de apoiar
   * da criatura que o personagem marcou como montado a partir do nosso
   * assistente"*. Então a faixa faz as duas coisas numa linha só — mostra quem
   * está marcado e aciona o Apoiar dele.
   *
   * Só aparece para quem tem companheiro à vista. Um personagem sem bicho nunca
   * vê esta faixa; o painel dele não fica mais comprido por causa de uma
   * mecânica que ele não usa.
   */
  #secaoCompanheiros(ctx) {
    const c = ctx.companheiro;
    const montaria = this.#faixaMontaria(ctx);

    // A seção existe sempre, como as irmãs dela. Antes ela se escondia de quem
    // não tinha bicho — o que protegia o painel do mago a pé e, de quebra,
    // escondia dele que a funcionalidade existia. Uma linha vazia com o botão
    // de marcar custa duas linhas e ensina o caminho.
    if (!ctx.temCompanheiros && !c.marcado) {
      return montaria + `<div class="ta-companheiro" data-marcado="false">` +
        `<span class="ta-vazio">${t("Companion.None")}</span>` +
        `<button type="button" class="ta-botao-leve" data-action="marcarCompanheiro">` +
        `<i class="fa-solid fa-paw"></i> ${t("Companion.Mark")}</button></div>`;
    }

    if (!c.marcado) {
      return montaria + `<div class="ta-companheiro" data-marcado="false">` +
        `<button type="button" class="ta-botao-leve" data-action="marcarCompanheiro">` +
        `<i class="fa-solid fa-paw"></i> ${t("Companion.Mark")}</button></div>`;
    }

    // A habilidade `mount` muda o que o bicho consegue fazer no turno em que
    // carrega alguém, e é a regra que o pedido do Will tocava. Vale uma
    // etiqueta, não um bloqueio: quem decide se está montado é a mesa.
    const marca = c.mount
      ? `<span class="ta-tag" data-tooltip="${esc(t("Companion.MountHint"))}">` +
        `<i class="fa-solid fa-horse"></i> ${t("Companion.Mount")}</span>`
      : `<span class="ta-tag ta-tag-fraca" data-tooltip="${esc(t("Companion.NoMountHint"))}">` +
        `${t("Companion.NoMount")}</span>`;

    return [
      montaria,
      `<div class="ta-companheiro" data-marcado="true">`,
      `<img src="${esc(c.img ?? "")}" alt="">`,
      `<span class="ta-companheiro-nome">${esc(c.nome)}</span>`,
      marca,
      `<button type="button" class="ta-botao-leve" data-action="apoiar"`,
      c.temApoiar ? "" : " disabled",
      ` data-tooltip="${esc(c.temApoiar ? t("Companion.SupportHint") : t("Companion.NoSupport", { nome: c.nome }))}">`,
      `<i class="fa-solid fa-hands-holding"></i> ${t("Companion.Support")}</button>`,
      `<button type="button" class="ta-botao-leve" data-action="marcarCompanheiro"`,
      ` data-tooltip="${esc(t("Companion.Change"))}"><i class="fa-solid fa-repeat"></i></button>`,
      `</div>`,
    ].join("");
  }

  /**
   * A faixa da MONTARIA.
   *
   * Duas fichas, uma token. Enquanto o par existe, esta linha é o lugar onde se
   * lembra disso — e onde se desfaz. Ela aparece montada (com o botão de
   * desmontar e o de salvaguarda dos dois) ou pronta para montar, quando há um
   * vínculo de montaria marcado.
   *
   * Nunca aparece para quem não tem vínculo de montaria: o painel de um mago a
   * pé não cresce por causa de uma mecânica que ele não usa.
   */
  #faixaMontaria(ctx) {
    const m = ctx.montaria;

    if (m.montado) {
      const outro = m.souCavaleiro ? m.par.montaria : m.par.cavaleiro;
      return [
        `<div class="ta-montaria" data-montado="true">`,
        `<i class="fa-solid fa-horse"></i>`,
        `<span class="ta-companheiro-nome">${esc(t("Mounted.RidingOn", { nome: outro.name }))}</span>`,
        `<button type="button" class="ta-botao-leve" data-action="salvaguardaMontada"`,
        ` data-tooltip="${esc(t("Mounted.SaveBothHint"))}">`,
        `<i class="fa-solid fa-shield-halved"></i></button>`,
        `<button type="button" class="ta-botao-leve" data-action="desmontar"`,
        ` data-tooltip="${esc(t("Mounted.DismountHint"))}">`,
        `<i class="fa-solid fa-person-walking"></i> ${t("Mounted.Dismount")}</button>`,
        `</div>`,
      ].join("");
    }

    if (!m.sugestao) return "";
    return [
      `<div class="ta-montaria" data-montado="false">`,
      `<i class="fa-solid fa-horse"></i>`,
      `<span class="ta-companheiro-nome">${esc(m.sugestao.name)}</span>`,
      `<button type="button" class="ta-botao-leve" data-action="montar"`,
      ` data-tooltip="${esc(t("Mounted.MountHint", { nome: m.sugestao.name }))}">`,
      `${t("Mounted.Mount")}</button>`,
      `</div>`,
    ].join("");
  }

  #colunaAlvos(ctx) {
    // O "voltar" só existe quando o painel foi aberto PELA lista do Mestre.
    // Num painel aberto da ficha não há para onde voltar, e um botão que não
    // faz nada é pior que botão nenhum.
    const volta = ctx.temVolta
      ? `<button type="button" class="ta-voltar" data-action="voltar" ` +
        `data-tooltip="${t("GM.BackHint")}"><i class="fa-solid fa-chevron-left"></i> ${t("GM.Back")}</button>`
      : "";

    // Em exploração quem aparece no cabeçalho é O PERSONAGEM, com uma etiqueta
    // dizendo de onde ele está agindo. Mostrar o nome do token do grupo seria
    // confuso: o jogador abriu o painel da personagem dele.
    const retrato = ctx.exploracao
      ? (ctx.ator?.prototypeToken?.texture?.src ?? ctx.ator?.img ?? "")
      : (ctx.token?.document?.texture?.src ?? ctx.ator?.img ?? "");
    const nomeTopo = ctx.exploracao ? (ctx.ator?.name ?? "—") : (ctx.token?.name ?? "—");
    const etiqueta = ctx.exploracao
      ? `<span class="ta-tag ta-tag-exploracao" data-tooltip="${esc(t("Assist.ExplorationHint"))}">` +
        `<i class="fa-solid fa-person-hiking"></i> ${esc(t("Assist.Exploration", { party: ctx.nomeDaParty }))}</span>`
      : "";

    const cabeca = [
      `<header class="ta-cabecalho">`,
      volta,
      `<img src="${esc(retrato)}" alt="">`,
      `<div><p class="ta-titulo">${esc(nomeTopo)} ${etiqueta}</p>`,
      `<p class="ta-motivo">${esc(ctx.agora)}</p></div>`,
      `<button type="button" class="ta-botao-leve" data-action="atualizar">` +
        `<i class="fa-solid fa-rotate"></i> ${t("Assist.Refresh")}</button>`,
      `</header>`,
    ].join("");

    if (ctx.inerte) {
      return `<section class="ta-coluna ta-coluna-alvos">${cabeca}` +
             `<p class="ta-aviso">${t("Assist.Inert")}</p></section>`;
    }
    if (ctx.erro) {
      return `<section class="ta-coluna ta-coluna-alvos">${cabeca}` +
             `<p class="ta-aviso">${esc(ctx.erro)}</p></section>`;
    }
    if (!ctx.spec) {
      return `<section class="ta-coluna ta-coluna-alvos">${cabeca}` +
             `<p class="ta-vazio">${t("Assist.PickAction")}</p></section>`;
    }

    const a = ctx.alvos;
    const unidade = canvas?.grid?.units ?? "ft";

    // Heal e Harm são a mesma magia em três formas. O seletor troca o alcance e
    // a área sem trocar de entrada no catálogo.
    const variantes = (ctx.spec.variants ?? []).map((v) =>
      `<button type="button" class="ta-variante" data-action="escolherVariante"` +
      ` data-variante-id="${esc(v.id)}" data-ativa="${v.id === ctx.spec.varianteAtiva}">` +
      `${esc(rotulo(v.label, v.id))}</button>`).join("");
    const barraVariantes = variantes ? `<div class="ta-variantes">${variantes}</div>` : "";
    const resumo = `<p class="ta-resumo">` +
      `${a.exploracao ? t("Assist.Adjacent") : t("Assist.Range", { alcance: a.alcance, unidade })} · ` +
      `${Number.isFinite(a.maxAlvos) ? t("Assist.MaxTargets", { n: a.maxAlvos }) : t("Assist.AllTargets")} · ` +
      `${t("Assist.Eligible", { n: a.elegiveis.length, total: a.candidatos.length })}` +
      `</p>`;

    const itens = a.candidatos.map((c) => {
      const marcado = this.#selecao.has(c.tokenId);
      const motivo = c.reason ? `<span class="ta-motivo">${esc(c.reason)}</span>` : "";
      const distancia = c.isSelf
        ? t("Assist.Self")
        : (c.naParty ? t("Assist.AdjacentShort")
                     : (Number.isFinite(c.distance) ? `${c.distance} ${esc(unidade)}` : "?"));

      // O Mestre vê o número; o jogador vê que existe um. Esconder a linha
      // inteira seria pior: ele deixaria de saber que a ação rola contra uma
      // defesa daquele alvo, que é informação de regra, não segredo.
      const cd = ctx.cdSlug
        ? `<span class="ta-cd" data-oculta="${!ctx.verCD}" data-tooltip="${esc(t(`Assist.DC.${ctx.cdSlug}`))}">` +
          `${t("Assist.DCShort")} ${ctx.verCD ? esc(ctx.cds[c.tokenId] ?? "—") : "?"}</span>`
        : "";

      return [
        `<li class="ta-candidato" data-status="${esc(c.status)}" data-token-id="${esc(c.tokenId)}"`,
        ` data-bloqueado="${c.blocked}" data-marcado="${marcado}"`,
        ` data-action="alternarAlvo">`,
        `<i class="ta-marca fa-solid ${marcado ? "fa-square-check" : "fa-square"}"></i>`,
        `<img src="${esc(c.img)}" alt="">`,
        `<div class="ta-candidato-texto"><span class="ta-candidato-nome">${esc(c.name)}</span>${motivo}</div>`,
        cd,
        `<span class="ta-distancia">${distancia}</span>`,
        `<button type="button" class="ta-botao-leve" data-action="focar" data-token-id="${esc(c.tokenId)}"`,
        ` data-tooltip="${t("Assist.Focus")}"><i class="fa-solid fa-crosshairs"></i></button>`,
        `</li>`,
      ].join("");
    });

    const lista = itens.length
      ? `<ul class="ta-lista-alvos">${itens.join("")}</ul>`
      : `<p class="ta-vazio">${t("Assist.NoCandidates")}</p>`;

    return `<section class="ta-coluna ta-coluna-alvos">${cabeca}${barraVariantes}${resumo}${lista}</section>`;
  }

  #rodape(ctx) {
    const spec = ctx.spec;
    const temCooldown = !!spec?.cooldowns?.length;
    const n = this.#selecao.size;
    const max = ctx.alvos?.maxAlvos ?? 1;

    const botoes = [
      `<button type="button" data-action="resolver" ${spec ? "" : "disabled"} class="ta-primario">` +
        `<i class="fa-solid fa-dice-d20"></i> ${t("Assist.Resolve")}</button>`,
      `<button type="button" data-action="aplicar" ${temCooldown ? "" : "disabled"}>` +
        `<i class="fa-solid fa-hourglass-start"></i> ${t("Assist.Apply")}</button>`,
      `<button type="button" data-action="limpar" ${temCooldown ? "" : "disabled"}>` +
        `<i class="fa-solid fa-hourglass-end"></i> ${t("Assist.Clear")}</button>`,
    ];
    if (ctx.temShield) {
      botoes.push(`<button type="button" data-action="shieldBlock">` +
        `<i class="fa-solid fa-shield-halved"></i> ${t("Assist.ShieldBlock")}</button>`);
    }
    // Só aparece para quem está segurando alguém — e aí o nome de quem é,
    // porque "soltar" sem dizer o quê é um botão que dá medo de apertar.
    if (ctx.agarrando.length) {
      const nomes = ctx.agarrando.map((a) => a.ator.name).join(", ");
      botoes.push(`<button type="button" data-action="soltarAgarre" ` +
        `data-tooltip="${esc(t("Assist.ReleaseHint", { nomes }))}">` +
        `<i class="fa-solid fa-hand-back-fist"></i> ${t("Assist.Release", { n: ctx.agarrando.length })}</button>`);
    }

    // SUSTENTAR (FASE 9b): um botão por instância viva desta origem, com o
    // motivo quando não dá ("já sustentado neste turno", "1 minuto").
    for (const inst of ctx.instancias ?? []) {
      const bloqueio = inst.jaNesteTurno ? t("Sustain.AlreadyThisTurnShort")
        : inst.noTeto ? t("Sustain.MaxReachedShort") : "";
      const quem = inst.alvos.map((a) => a.name).join(", ");
      botoes.push(`<button type="button" data-action="sustentar" data-instancia-id="${esc(inst.id)}"` +
        ` ${bloqueio ? "disabled" : ""} data-tooltip="${esc(bloqueio || quem)}">` +
        `<i class="fa-solid fa-arrows-rotate"></i> ${esc(t("Sustain.Button", { nome: inst.nome, n: inst.alvos.length }))}</button>`);
    }

    return `<footer class="ta-rodape">` +
      `<span class="ta-motivo">${spec ? (Number.isFinite(max) ? t("Assist.Selected", { n, max }) : t("Assist.SelectedAll", { n })) : ""}</span>` +
      `<div class="ta-botoes">${botoes.join("")}</div></footer>`;
  }

  // --- ações ----------------------------------------------------------------

  /**
   * Os candidatos para esta ação — pelo mapa, ou pelo grupo em exploração.
   *
   * Um caminho só, usado tanto pelo desenho quanto pela hora de agir, para as
   * duas nunca discordarem. (Foi discordância entre duas cópias da mesma regra
   * que produziu a regressão dos efeitos sintéticos na 1.0.0.)
   */
  #alvosDe(spec) {
    const adaptador = this.#adaptador;
    if (this.naParty) {
      const membros = adaptador?.partyMembers?.(this.actor) ?? [];
      return resolverNaParty(this.actor, membros, spec.targeting ?? {}, { adapter: adaptador, spec });
    }
    return resolverAlvos(this.#token, spec.targeting ?? {}, { adapter: adaptador, spec });
  }

  /** Recalcula os candidatos na hora da ação: a cena pode ter mudado. */
  #recalcular() {
    const spec = this.#specAtual();
    if (!spec) return null;
    try {
      return this.#alvosDe(spec);
    } catch (err) {
      ui.notifications?.error(err?.message ?? String(err));
      return null;
    }
  }

  static async #escolherAcao(_evento, alvo) {
    const id = alvo?.dataset?.acaoId;
    if (!id || id === this.#acaoId) return;
    this.#acaoId = id;
    this.#varianteId = null;
    this.#selecao.clear();
    await this.render();
  }

  static async #alternarAlvo(_evento, alvo) {
    const id = alvo?.dataset?.tokenId;
    if (!id) return;
    if (this.#selecao.has(id)) {
      this.#selecao.delete(id);
    } else {
      const max = this.#recalcular()?.maxAlvos ?? 1;
      // Ao estourar o teto, o mais antigo sai. Clicar nunca é recusado em
      // silêncio — seria o tipo de UI que faz o jogador clicar duas vezes.
      // Área sem teto (emanação) não expulsa ninguém.
      while (Number.isFinite(max) && this.#selecao.size >= max) {
        this.#selecao.delete(this.#selecao.values().next().value);
      }
      this.#selecao.add(id);
    }
    await this.render();
  }

  static async #focar(evento, alvo) {
    evento.stopPropagation();
    const token = canvas?.tokens?.get(alvo?.dataset?.tokenId);
    // Em exploração não há token individual para centralizar: o companheiro
    // está dentro do token do grupo. Dizer isso é melhor que um clique morto.
    if (!token) return void ui.notifications?.info(t("Assist.NoTokenToFocus"));
    await canvas.animatePan({ x: token.center.x, y: token.center.y, duration: 250 });
    token.control({ releaseOthers: true });
  }

  static async #atualizar() { await this.render(); }

  /** Fecha esta tela e devolve a lista do Mestre no mesmo lugar. */
  static async #voltarParaLista() {
    const volta = this.#voltar;
    if (typeof volta !== "function") return;
    await this.close();
    volta();
  }

  static async #escolherVariante(_evento, alvo) {
    const id = alvo?.dataset?.varianteId;
    if (!id || id === this.#varianteId) return;
    this.#varianteId = id;
    this.#selecao.clear();   // a variante muda o alcance: a escolha anterior pode ter saído
    await this.render();
  }

  static async #alternarIndisponiveis() {
    this.#mostrarIndisponiveis = !this.#mostrarIndisponiveis;
    await this.render();
  }

  static async #aplicar() {
    const spec = this.#specAtual();
    if (!spec) return;
    const ids = spec.cooldowns ?? [];
    if (!ids.length) return void ui.notifications?.info(t("Assist.NoCooldownForAction"));

    const resultado = this.#recalcular();
    const escolhidos = (resultado?.candidatos ?? []).filter((c) => this.#selecao.has(c.tokenId));
    if (!escolhidos.length) return void ui.notifications?.warn(t("Assist.SelectTargetFirst"));

    const aplicados = await this.#aplicarCooldowns(spec, escolhidos, { todos: true });
    if (aplicados) ui.notifications?.info(t("Assist.Applied", { n: aplicados }));
    await this.render();
  }

  /**
   * Aplica os cooldowns de uma ação.
   *
   * `todos: false` PULA os cooldowns disparados por evento (`applyOn`) — é o
   * caso do Escudo: a recarga de 10 minutos não nasce de lançar a magia, e sim
   * de usar o Shield Block. Resolver a ação não pode criá-la; o botão manual,
   * que é alavanca de teste, pode.
   *
   * O carimbo do INÍCIO é um só para todos os alvos: a imunidade do Tratar
   * Ferimentos dura 1 hora a partir de quando o tratamento COMEÇOU, não de
   * quando terminou — "once per hour, not once per 70 minutes" (A4).
   */
  async #aplicarCooldowns(spec, escolhidos, { todos = false, inicioEm = null } = {}) {
    const inicio = inicioEm ?? TimeService.now();
    const portadores = escolhidos.length ? escolhidos : [{ actor: this.actor, name: this.actor?.name }];
    let aplicados = 0;

    // O item que a ação usa viaja junto porque é a melhor fonte de ÍCONE para
    // as recargas que não têm efeito no compêndio: o ícone da magia na ficha
    // sempre existe, ao contrário dos caminhos que eu escrevia de cabeça no
    // JSON — o log da 1.0.0 estava cheio de "Invalid Asset" por causa disso.
    const item = this.#adaptador?.actionItem?.(this.actor, spec) ?? null;

    for (const id of spec.cooldowns ?? []) {
      const def = CooldownRegistry.definicao(id);
      // Imunidade que nasce no FIM de um efeito (FASE 9): nunca no clique.
      if (def?.anchor === "effect-end") continue;
      if (!todos && def?.applyOn?.length) {
        log.debug(`${id} não se aplica ao resolver: depende de ${def.applyOn.join(", ")}`);
        continue;
      }
      // Cooldown que mora em quem age acontece UMA vez, não uma por alvo.
      const destinos = def?.appliesTo === "origin" ? [portadores[0]] : portadores;
      for (const c of destinos) {
        try {
          await CooldownRegistry.aplicar(id, {
            origem: this.actor, alvo: c.actor, adaptador: this.#adaptador, inicioEm: inicio, item,
          });
          aplicados++;
        } catch (err) {
          log.error(`aplicar ${id} em ${c.name}:`, err?.message ?? err);
          ui.notifications?.error(`${c.name}: ${err?.message ?? err}`);
        }
      }
    }
    return aplicados;
  }

  static async #limpar() {
    const spec = this.#specAtual();
    if (!spec?.cooldowns?.length) return;
    const resultado = this.#recalcular();
    const escolhidos = (resultado?.candidatos ?? []).filter((c) => this.#selecao.has(c.tokenId));
    if (!escolhidos.length) return void ui.notifications?.warn(t("Assist.SelectTargetFirst"));

    for (const c of escolhidos) {
      for (const id of spec.cooldowns) {
        try {
          // Com vários curandeiros sobre o mesmo alvo, perguntar de qual —
          // apagar tudo devolveria a ação a quem a regra não devolveu.
          const entradas = this.#entradas(id, c.actor);
          if (entradas.length > 1) {
            const def = CooldownRegistry.efetiva(id, { origem: this.actor, alvo: c.actor, adaptador: this.#adaptador });
            await escolherOrigens(c.actor, def, entradas, { adaptador: this.#adaptador });
            continue;
          }
          await CooldownRegistry.limpar(id, { origem: this.actor, alvo: c.actor, adaptador: this.#adaptador });
        } catch (err) {
          log.error(`limpar ${id} em ${c.name}:`, err?.message ?? err);
        }
      }
    }
    ui.notifications?.info(t("Assist.Cleared"));
    await this.render();
  }

  /** A ação escolhida, com a variante aplicada. */
  #specAtual() {
    const base = this.#acaoId ? ActionCatalog.obter(this.#acaoId) : null;
    if (!base) return null;
    return base.variants?.length ? ActionCatalog.comVariante(base, this.#varianteId) : base;
  }

  /** Curandeiros que hoje seguram esta imunidade sobre este ator. */
  #entradas(id, ator) {
    const def = CooldownRegistry.efetiva(id, { origem: this.actor, alvo: ator, adaptador: this.#adaptador });
    return def ? (this.#adaptador?.cooldownEntries?.(ator, def) ?? []) : [];
  }

  /** Clique na lista "em vigor": abre o pop-up de remoção por curandeiro. */
  static async #gerirImunidade(_evento, alvo) {
    const id = alvo?.dataset?.cooldownId;
    if (!id) return;
    const def = CooldownRegistry.efetiva(id, { origem: this.actor, alvo: this.actor, adaptador: this.#adaptador });
    const entradas = this.#entradas(id, this.actor);
    if (!def || !entradas.length) return void ui.notifications?.info(t("Immunity.NothingToRemove"));
    await escolherOrigens(this.actor, def, entradas, { adaptador: this.#adaptador });
    await this.render();
  }

  /** Soltar de propósito quem este personagem agarrou. Alavanca de mesa. */
  static async #soltarAgarre() {
    const n = await this.#adaptador?.releaseGrapples?.(this.actor);
    ui.notifications?.[n ? "info" : "warn"](
      n ? t("Assist.Released", { n }) : t("Assist.NothingHeld"));
    await this.render();
  }

  /**
   * Vínculos: quem é familiar, companheiro ou montaria deste personagem.
   *
   * Pedido do Will: *"que seja possível definir qual ficha de qual personagem é
   * um familiar, animal companion e etc de outro"*. O PAPEL importa e não é
   * enfeite: é ele que diz de quem o botão Apoiar fala e em quem o botão Montar
   * vai subir. Por isso a pergunta é uma só, com os dois campos — marcar sem
   * dizer o papel deixaria o módulo adivinhando depois.
   */
  static async #marcarCompanheiro() {
    const ad = this.#adaptador;
    const candidatos = ad?.bondCandidates?.(this.actor) ?? [];
    if (!candidatos.length) return void ui.notifications?.warn(t("Companion.NoneVisible"));

    const atuais = ad?.bonds?.(this.actor) ?? [];
    const jaTem = new Map(atuais.map((v) => [v.uuid, v.papel]));

    const linhas = candidatos.map((a) => {
      const papel = jaTem.get(a.uuid) ?? "";
      const opcoes = ["", ...(ad?.bondRoles?.() ?? [])].map((p) =>
        `<option value="${esc(p)}"${p === papel ? " selected" : ""}>` +
        `${p ? esc(t(`Bond.Role.${p}`)) : `— ${t("Companion.None")} —`}</option>`).join("");
      return `<div class="ta-vinculo-linha">` +
        `<img src="${esc(a.img ?? "")}" alt="">` +
        `<span class="ta-vinculo-nome">${esc(a.name)}</span>` +
        `<select name="${esc(a.uuid)}">${opcoes}</select></div>`;
    }).join("");

    const escolhas = await foundry.applications.api.DialogV2.prompt({
      window: { title: t("Bond.Title"), icon: "fa-solid fa-link" },
      classes: ["trovador-assistant", "ta-vinculos"],
      content: `<p class="ta-motivo">${t("Bond.Hint")}</p><div class="ta-vinculo-lista">${linhas}</div>`,
      ok: {
        label: t("Bond.Confirm"),
        callback: (_e, botao) => Object.fromEntries(
          [...botao.form.elements].filter((el) => el.name).map((el) => [el.name, el.value])),
      },
      rejectClose: false,
      position: { width: 420 },
    }).catch(() => null);
    if (!escolhas) return;

    let mudou = 0;
    for (const [uuid, papel] of Object.entries(escolhas)) {
      const antes = jaTem.get(uuid) ?? "";
      if (papel === antes) continue;
      const outro = await fromUuid(uuid).catch(() => null);
      if (!outro) continue;
      if (papel) await ad.bind(this.actor, outro, papel);
      else await ad.unbind(this.actor, outro);
      mudou++;
    }
    ui.notifications?.info(mudou ? t("Bond.Saved", { n: mudou }) : t("Bond.NoChange"));
    await this.render();
  }

  /**
   * Aciona o Apoiar do companheiro marcado.
   *
   * O módulo de companheiros para no card de chat e deixa um link para alguém
   * clicar; aplicar o efeito em quem mandou é o passo que ninguém automatiza, e
   * é exatamente o que o Will pediu do assistente.
   */
  static async #apoiar() {
    const r = await this.#adaptador?.triggerSupport?.(this.actor);
    if (!r?.ok) return void ui.notifications?.warn(r?.motivo ?? t("Companion.NoneMarked"));

    if (!r.efeito) ui.notifications?.info(r.motivo);
    else ui.notifications?.info(t("Companion.Supported", { nome: r.nome, n: r.aplicados ?? 0 }));

    // A regra que o pedido tocava, dita no momento em que importa: sem a
    // habilidade `mount`, um companheiro carregando cavaleiro não pode mover E
    // apoiar no mesmo turno.
    if (!r.mount) ui.notifications?.warn(t("Companion.MountWarning", { nome: r.nome }));
    await this.render();
  }

  /** Monta na montaria vinculada. O resto (arte, tamanho) é do Shapeshift. */
  static async #montar() {
    const ad = this.#adaptador;
    const m = ad?.mountedOverview?.(this.actor);
    if (!m?.sugestao) return void ui.notifications?.warn(t("Mounted.NoBond"));
    const r = await ad?.mountUp?.(this.actor, m.sugestao);
    ui.notifications?.[r?.ok ? "info" : "warn"](
      r?.ok ? t("Mounted.Mounted", { nome: m.sugestao.name }) : (r?.motivo ?? t("Mounted.Failed")));
    await this.render();
  }

  static async #desmontar() {
    const r = await this.#adaptador?.dismount?.(this.actor);
    ui.notifications?.[r?.ok ? "info" : "warn"](
      r?.ok ? t("Mounted.Dismounted") : (r?.motivo ?? t("Mounted.Failed")));
    await this.render();
  }

  /**
   * Salvaguarda do par, escolhendo quem rola.
   *
   * Existe ao lado da oferta automática porque nem toda salvaguarda nasce de um
   * card com botão — às vezes o Mestre só diz "todo mundo faz Reflexos", e aí
   * este botão resolve os dois de uma vez.
   */
  static async #salvaguardaMontada() {
    const ad = this.#adaptador;
    const par = ad?.mountedPair?.(this.actor);
    if (!par) return void ui.notifications?.warn(t("Mounted.NotMounted"));

    const tipo = await foundry.applications.api.DialogV2.wait({
      window: { title: t("Mounted.SaveTitle"), icon: "fa-solid fa-shield-halved" },
      classes: ["trovador-assistant"],
      content: `<p class="ta-motivo">${t("Mounted.SavePick")}</p>`,
      buttons: [
        { action: "fortitude", label: t("Mounted.Save.fortitude") },
        { action: "reflex", label: t("Mounted.Save.reflex"), default: true },
        { action: "will", label: t("Mounted.Save.will") },
      ],
      rejectClose: false,
    }).catch(() => null);
    if (!tipo) return;

    const quem = await ad.askWho(par, {
      titulo: t("Mounted.SaveTitle"),
      texto: t("Mounted.SaveWho", { tipo: t(`Mounted.Save.${tipo}`) }),
      permitirAmbos: true,
    });
    if (!quem) return;
    for (const a of quem) await ad.rollSave(a, tipo);
  }

  static async #sustentar(_evento, alvo) {
    const id = alvo?.dataset?.instanciaId;
    if (!id) return;
    await Sustentar.sustentar(id, { origem: this.actor, origemToken: this.#token, adaptador: this.#adaptador });
    if (this.rendered) await this.render();
  }

  static async #shieldBlock() {
    const feito = await this.#adaptador?.triggerShieldBlock?.(this.actor, { manual: true });
    ui.notifications?.[feito ? "info" : "warn"](t(feito ? "Assist.ShieldDone" : "Assist.ShieldNone"));
    await this.render();
  }

  /**
   * Resolve de verdade: marca os alvos, aciona o sistema, aplica as imunidades.
   *
   * Recusa alvos bloqueados em vez de "resolver assim mesmo" — era exatamente a
   * queixa do Will sobre o Escudo: a imunidade existia e não impedia nada.
   */
  static async #resolver() {
    let spec = this.#specAtual();
    if (!spec) return void ui.notifications?.warn(t("Assist.PickAction"));

    const resultado = this.#recalcular();
    const escolhidos = (resultado?.candidatos ?? []).filter((c) => this.#selecao.has(c.tokenId));
    const precisaAlvo = (spec.targeting?.rangeType ?? "touch") !== "self";
    if (precisaAlvo && !escolhidos.length) {
      // "Escolha um alvo" é uma resposta inútil quando NÃO HÁ alvo escolhível.
      // Se há candidatos e nenhum serve, o certo é dizer o que impede cada um.
      const candidatos = resultado?.candidatos ?? [];
      if (candidatos.length && !candidatos.some((c) => !c.blocked)) {
        const unidade = canvas?.grid?.units ?? "ft";
        return void ui.notifications?.warn(t("Assist.NoEligibleTarget", {
          detalhe: candidatos.slice(0, 4)
            .map((c) => `${c.name} (${c.reason ?? t(`Assist.Status.${c.status}`)})`).join("; "),
          alcance: resultado?.alcance ?? "?",
          unidade,
        }));
      }
      return void ui.notifications?.warn(t("Assist.SelectTargetFirst"));
    }

    const bloqueados = escolhidos.filter((c) => c.blocked);
    if (bloqueados.length) {
      // DIZER O MOTIVO, não só "bloqueado". Queixa do Will depois do teste de
      // jogo: *"Trip fora de alcance não informa fora de alcance"*. A lista de
      // alvos já trazia o motivo em cada linha, mas o aviso da recusa era
      // genérico — e é o aviso que a pessoa lê no calor do combate. Agora cada
      // nome vem com a sua razão, e o alcance da ação vem junto, porque numa
      // manobra ele muda conforme a arma na mão.
      const unidade = canvas?.grid?.units ?? "ft";
      const detalhe = bloqueados
        .map((c) => `${c.name} (${c.reason ?? t(`Assist.Status.${c.status}`)})`)
        .join("; ");
      return void ui.notifications?.warn(t("Assist.BlockedTargetsWhy", {
        detalhe,
        alcance: resultado?.alcance ?? "?",
        unidade,
      }));
    }

    // Carimbo do início da atividade, tirado ANTES de acionar o sistema.
    // DESTINY (FASE 9b): só na variante que declara `destinyOf` (2 ações).
    // Escolhida ANTES de acionar o sistema, porque a instância criada no
    // resolver precisa saber qual Destiny vai repetir ao Sustentar.
    let destino = null;
    if (spec.destinyOf) {
      destino = await Destinos.escolher(spec, {
        origem: this.actor, origemToken: this.#token, adaptador: this.#adaptador, resultado, escolhidos,
      });
      if (destino === false) return;
    }
    if (destino) spec = { ...spec, _destino: { id: destino.id } };

    const inicio = TimeService.now();

    let saida = null;
    try {
      saida = await this.#adaptador?.resolve?.(this.actor, spec, escolhidos);
    } catch (err) {
      log.error(`resolver ${spec.id}:`, err?.message ?? err);
      return void ui.notifications?.error(`${rotulo(spec.label, spec.id)}: ${err?.message ?? err}`);
    }

    // Nenhuma via respondeu. Dizer isso é obrigatório: fingir que resolveu e
    // aplicar a imunidade deixaria o personagem bloqueado sem ter agido.
    if (!saida) {
      return void ui.notifications?.warn(t("Assist.NoResolutionPath", {
        acao: rotulo(spec.label, spec.id),
      }));
    }

    // O SISTEMA RECUSOU (1.6.1): sem espaço de magia, sem Foco, sem uso inato.
    // O PF2e já mostrou o motivo; aqui só se confirma que nada foi aplicado —
    // nem efeito, nem imunidade, nem Destiny.
    if (saida.recusado) {
      ui.notifications?.warn(t("Assist.CastRefused", { acao: rotulo(spec.label, spec.id) }));
      if (this.rendered) await this.render();
      return;
    }

    // A imunidade pode depender do resultado chegar ao chat. O carimbo de
    // início continua sendo o de AGORA, não o do resultado: a janela de 1 hora
    // do Tratar Ferimentos cobre os 10 minutos de tratamento, e não começa
    // depois deles ("once per hour, not once per 70 minutes").
    if (saida.aguardando) {
      ui.notifications?.info(t("Assist.WaitingResult", { acao: rotulo(spec.label, spec.id) }));
      const resultado = await saida.aguardando;
      if (!resultado) {
        ui.notifications?.warn(t("Assist.NoResult", { acao: rotulo(spec.label, spec.id) }));
        if (this.rendered) await this.render();
        return;
      }
    }

    // SEM BENEFÍCIO, SEM IMUNIDADE. Apontado pelo Will na 0.9.0: o Rousing
    // Splash avisava a imunidade mas os PV temporários não entravam, então o
    // alvo saía imune sem ter ganhado nada. Quando a ação declara um efeito,
    // ele é a prova de que aconteceu; se nenhum foi aplicado, a imunidade não
    // nasce e o painel diz por quê.
    // Só vale a pena barrar quando há imunidade em jogo: se a ação não gera
    // cooldown, "já tinha o efeito" não é problema nenhum (o Escudo relançado
    // é o caso).
    if (spec.effectUuid && spec.cooldowns?.length && saida.efeitos && saida.efeitos.aplicados === 0) {
      ui.notifications?.warn(t("Assist.NoEffectApplied", {
        acao: rotulo(spec.label, spec.id),
        motivo: saida.efeitos.pulados ? t("Assist.AlreadyHadEffect") : t("Assist.EffectRefused"),
      }));
      if (this.rendered) await this.render();
      return;
    }

    const aplicados = await this.#aplicarCooldowns(spec, escolhidos, { todos: false, inicioEm: inicio });

    if (destino) {
      await Destinos.executar(destino, {
        origem: this.actor, origemToken: this.#token, adaptador: this.#adaptador, spec,
        primarios: escolhidos.map((c) => c.actor).filter(Boolean),
        secundario: destino.secundario?.actor ?? null,
        instancia: saida.efeitos?.instancia ?? null,
      });
    }
    ui.notifications?.info(t("Assist.Resolved", {
      acao: rotulo(spec.label, spec.id),
      via: saida.via,
      n: aplicados,
      efeitos: saida.efeitos?.aplicados ?? 0,
    }));
    if (this.rendered) await this.render();
  }
}

/** Um painel por token; reabrir traz o mesmo à frente em vez de empilhar. */
const abertos = new Map();

/**
 * `voltar` liga a navegação do painel do Mestre: com ele, TODOS os tokens
 * compartilham uma janela só (chave "gm"), porque o fluxo lá é lista → ficha →
 * lista, e não dez janelas empilhadas. Sem ele, cada token tem a sua, que é o
 * certo para quem abriu da própria ficha.
 */
export function abrirPainel(token, { voltar = null, posicao = null, atorDaParty = null } = {}) {
  if (!token) { ui.notifications?.warn(t("Assist.NoToken")); return null; }
  // Em exploração vários personagens dividem o MESMO token do grupo, então a
  // chave tem de ser a do personagem — senão o segundo a abrir o painel
  // sequestraria a janela do primeiro.
  const chave = voltar ? "gm"
              : (atorDaParty?.id ?? token.id ?? token.actor?.id ?? "?");

  let painel = abertos.get(chave);
  if (painel && painel.rendered) {
    painel.definirVolta(voltar);
    if (painel.token !== token) painel.trocarToken(token);
    else painel.render();
    painel.bringToFront?.();
    return painel;
  }

  painel = new AssistPanel(token, { id: `trovador-assist-${chave}`, voltar, atorDaParty });
  abertos.set(chave, painel);
  painel.render({ force: true, ...(posicao ? { position: posicao } : {}) });
  return painel;
}

/**
 * Fecha um painel pela chave, guardando onde ele estava.
 *
 * Só a posição da JANELA viaja entre as duas telas, nunca o tamanho: a lista é
 * estreita e o assistente é largo, e herdar a largura um do outro deixaria as
 * duas erradas.
 */
export function fecharPainel(chave, { guardarPosicaoEm = null } = {}) {
  const painel = abertos.get(chave);
  if (!painel?.rendered) return false;
  if (typeof guardarPosicaoEm === "function") {
    const p = painel.position ?? {};
    guardarPosicaoEm({ left: p.left, top: p.top });
  }
  painel.close();
  return true;
}

/**
 * Mantém os painéis abertos em dia.
 *
 * Achado do teste da 0.5.0, duas queixas com a MESMA causa: a etiqueta "sem
 * item" continuava depois de o personagem ganhar o item, e a imunidade
 * continuava na lista de alvos depois de removida à mão. O painel desenhava uma
 * fotografia e ninguém a atualizava. Agora ele ouve o mundo.
 *
 * Com um respiro de 100 ms porque estes ganchos vêm em rajada — aplicar um
 * efeito dispara três ou quatro de uma vez, e redesenhar a cada um pisca a tela.
 */
export function registrarAtualizacoesDoPainel() {
  let pendente = null;
  const redesenhar = () => {
    clearTimeout(pendente);
    pendente = setTimeout(() => {
      for (const painel of abertos.values()) if (painel.rendered) painel.render();
    }, 100);
  };
  for (const gancho of ["createItem", "deleteItem", "updateItem", "updateActor",
                        "updateWorldTime", "createToken", "updateToken", "deleteToken"]) {
    Hooks.on(gancho, redesenhar);
  }
}

/** Aceita token, TokenDocument ou ator — a API pública é tolerante. */
export function abrirPara(algo) {
  if (!algo) return abrirPainel(canvas?.tokens?.controlled?.[0] ?? null);
  if (algo.object?.actor) return abrirPainel(algo.object);       // TokenDocument
  if (algo.actor) return abrirPainel(algo);                      // Token
  if (algo.documentName === "Actor") {
    const token = algo.getActiveTokens?.(true, false)?.[0] ?? algo.getActiveTokens?.()?.[0];
    if (token) return abrirPainel(token);

    // SEM TOKEN PRÓPRIO — o caso do modo de exploração, e a queixa do Will
    // depois do teste de jogo: em exploração o Pathfinder recolhe os tokens
    // individuais e põe um do GRUPO no mapa regional, e o painel morria aqui,
    // justo quando o Tratar Ferimentos é mais usado. Se o grupo está na cena, o
    // personagem age a partir dele, com os companheiros todos adjacentes.
    const adaptador = game.modules.get(MODULE_ID)?.api?.adapter ?? null;
    const daParty = adaptador?.partyToken?.(algo) ?? null;
    if (daParty) {
      log.info(`${algo.name} sem token na cena; agindo pelo token do grupo "${daParty.name}"`);
      return abrirPainel(daParty, { atorDaParty: algo });
    }

    ui.notifications?.warn(t("Assist.NoTokenForActor"));
    return null;
  }
  return abrirPainel(null);
}
