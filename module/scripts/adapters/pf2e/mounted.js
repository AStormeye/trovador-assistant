/**
 * MONTARIA — duas fichas, uma token.
 *
 * Pedido do Will, depois de a mesa começar a sofrer com isso:
 *
 *   > *"AO montar o personagem, as duas tokens desaparecem e fica apenas uma,
 *   > montada. Quando essa token sofrer dano, abrir um pop-up para definir qual
 *   > personagem da token vai tomar o dano. Quando for necessário um teste de
 *   > resistência, o mesmo pop-up... e o mesmo ocorreria no efeito."*
 *
 * E a observação que orienta tudo: *"Nós já temos a ferramenta para mudar a
 * token (o Shapeshifter...) e já temos a ferramenta para realizar a mudança
 * através do assistant. Só precisamos comunicar essas duas ferramentas."*
 *
 * ────────────────────────────────────────────────────────────────────────────
 * A DIVISÃO DE TRABALHO, que é o ponto inteiro deste arquivo.
 *
 *   O SHAPESHIFT cuida da APARÊNCIA: arte e tamanho da token, disparados pelo
 *   slug de um efeito. Ele já faz isso bem e não precisa saber de montaria.
 *
 *   ESTE MÓDULO cuida do ESTADO: aplica o efeito que o Shapeshift escuta,
 *   esconde a token do bicho, mantém as duas posições juntas, e depois decide
 *   quem leva dano, quem rola salvaguarda e em quem cai cada efeito.
 *
 * Eles não se chamam. Conversam pelo SLUG do efeito, que é configurável — o
 * acoplamento mais fino possível entre dois módulos. Se um dia o Shapeshift
 * sumir, a parte de estado continua funcionando; a token é que fica com a arte
 * antiga.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * DECISÃO: QUEM SOBREVIVE É A TOKEN DO CAVALEIRO. Escolha do Will, e é a certa
 * pelos motivos que ele não precisou dizer: a token continua sendo do jogador,
 * então a VISÃO e a PROPRIEDADE dela continuam certas. Se sobrevivesse a do
 * bicho, um jogador passaria o combate enxergando pelos olhos do cavalo e sem
 * controlar a própria token.
 *
 * A token do bicho é ESCONDIDA, nunca apagada. Apagar perderia efeitos, posição
 * e configuração daquela token, e desmontar teria de recriá-la do protótipo —
 * que não é a mesma coisa.
 */

import { FLAG_SCOPE, log, t, setting, SETTINGS, rotulo } from "../../core/constants.js";
import { souOGmEleito, SocketBridge } from "../../core/SocketBridge.js";
import { vinculoComPapel, donoDe, apagar } from "./bonds.js";

/** Slug do efeito que marca "montado". É por ele que o Shapeshift escuta. */
export const SLUG_MONTADO = "trovador-montado";

/** Slug do efeito que marca "fundido no eidolon" (Summoner). */
export const SLUG_FUNDIDO = "trovador-fundido";

/** Arte própria dos dois efeitos de par. Ver `iconeDe` em effects.js. */
const ARTE_MONTADO = "modules/trovador-assistant/assets/montado.webp";
const ARTE_FUNDIDO = "modules/trovador-assistant/assets/fundido.webp";

/**
 * Os dois modos do par.
 *
 * `montaria` — cavaleiro e montaria. A token que FICA é a do cavaleiro, e cada
 * golpe pergunta quem leva, porque os dois são alvos separados.
 *
 * `eidolon` — Fundir-se no Eidolon, do Invocador. A token que fica é a do
 * EIDOLON, e não há pergunta nenhuma: *"You can't be separately targeted while
 * you are melded into the eidolon"*. O invocador não é um alvo, é um passageiro.
 *
 * A máquina é a mesma e a inversão é só de papéis, o que exige ler o registro
 * com cuidado: quem carrega a marca `montado` é sempre **quem fica com a
 * token**, e `montariaUuid` aponta sempre para **quem foi escondido**. No modo
 * montaria isso é o cavaleiro apontando para o bicho; no modo eidolon é o
 * eidolon apontando para o invocador. Os nomes dos campos vieram do primeiro
 * caso e ficaram; a regra acima é o que vale.
 */
export const MODO_MONTARIA = "montaria";
export const MODO_EIDOLON = "eidolon";

/**
 * ESCONDER uma token de verdade — e por que `hidden` sozinho não esconde.
 *
 * `hidden: true` tira a token dos jogadores e deixa o mestre vendo um fantasma
 * por cima da token que ficou. A queixa do Will era essa, duas versões
 * seguidas. Medido no Foundry 14 da mesa dele: o `alpha` do documento vai
 * direto para o `alpha` do mesh, então `alpha: 0` apaga o desenho para todo
 * mundo, mestre incluído — o que faltava era também calar o NOME e as BARRAS,
 * que são filhos separados do objeto e continuam aparecendo no hover.
 *
 * Os três valores anteriores voltam ao desfazer. Guardar e devolver é o que
 * separa "escondi" de "estraguei": quem pinta uma token a 0.6 e mostra o nome
 * sempre quer as duas coisas de volta.
 */
async function esconder(tk) {
  const NADA = CONST.TOKEN_DISPLAY_MODES.NONE;
  const anterior = {
    // Um 0 aqui só pode significar "já estava escondida" — guardá-lo devolveria
    // a token invisível para sempre, e o erro barato é devolvê-la visível.
    alpha: (tk.document.alpha ?? 1) || 1,
    displayName: tk.document.displayName,
    displayBars: tk.document.displayBars,
  };
  await tk.document.update(
    { hidden: true, alpha: 0, displayName: NADA, displayBars: NADA },
    { [FLAG_SCOPE]: { bypass: true } });
  return anterior;
}

async function revelar(tk, anterior, extra = {}) {
  const a = anterior ?? {};
  await tk.document.update({
    hidden: false,
    alpha: (a.alpha ?? 1) || 1,
    ...(Number.isInteger(a.displayName) ? { displayName: a.displayName } : {}),
    ...(Number.isInteger(a.displayBars) ? { displayBars: a.displayBars } : {}),
    ...extra,
  }, { [FLAG_SCOPE]: { bypass: true } });
}

/**
 * Conserta pares montados por versões anteriores a esta.
 *
 * O par da mesa do Will foi montado antes de `esconder` existir: o registro não
 * tem `ocultacao`, e a token do bicho está lá, visível para o mestre. Pedir que
 * ele desmonte e monte de novo para colher o conserto é transferir para a mesa
 * um trabalho que é do código. Isto roda uma vez, no arranque do mestre.
 */
export async function repararOcultacao() {
  if (!game.user?.isGM) return 0;
  let consertados = 0;
  for (const ator of game.actors ?? []) {
    const reg = ator.flags?.[FLAG_SCOPE]?.montado;
    if (!reg || reg.ocultacao) continue;
    const tk = canvas?.tokens?.get(reg.tokenMontariaId)
      ?? (await fromUuid(reg.montariaUuid))?.getActiveTokens?.(false, false)?.[0] ?? null;
    if (!tk) continue;
    const ocultacao = await esconder(tk);
    await ator.update({ [`flags.${FLAG_SCOPE}.montado.ocultacao`]: ocultacao });
    consertados++;
    log.info(`ocultação reparada no par de ${ator.name} (montado por uma versão anterior)`);
  }
  return consertados;
}

/** Reentrância: enquanto isto é verdade, o módulo não intercepta a si mesmo. */
let roteando = false;

// ══ estado ════════════════════════════════════════════════════════════════

/** Este ator está montado? Devolve o registro, ou null. */
export function montariaDe(ator) {
  const reg = ator?.flags?.[FLAG_SCOPE]?.montado ?? null;
  if (!reg?.montariaUuid) return null;
  let montaria = null;
  try { montaria = fromUuidSync(reg.montariaUuid); } catch { montaria = null; }
  if (!montaria) return null;
  return { ...reg, montaria };
}

/** Este ator É a montaria de alguém agora? Devolve o cavaleiro, ou null. */
export function cavaleiroDe(ator) {
  const uuid = ator?.flags?.[FLAG_SCOPE]?.carregando ?? null;
  if (!uuid) return null;
  try { return fromUuidSync(uuid) ?? null; } catch { return null; }
}

/**
 * O PAR deste ator: quem mais responde pela token montada.
 *
 * É a função que todo interceptador chama primeiro. Devolve null quando o ator
 * não está em par — e aí nada é interceptado, que é o caso da esmagadora
 * maioria das fichas da mesa.
 */
export function parDe(ator) {
  const montado = montariaDe(ator);
  if (montado) {
    return { cavaleiro: ator, montaria: montado.montaria, modo: montado.modo ?? MODO_MONTARIA };
  }
  const cav = cavaleiroDe(ator);
  if (cav) {
    return { cavaleiro: cav, montaria: ator,
             modo: montariaDe(cav)?.modo ?? MODO_MONTARIA };
  }
  return null;
}

/**
 * Este par se PERGUNTA quem leva as coisas?
 *
 * Montaria sim: cavalo e cavaleiro são dois alvos numa token só, e decidir qual
 * deles leva o golpe é justamente o que o pop-up existe para fazer.
 *
 * Eidolon não, e a regra é explícita: *"You can't be separately targeted while
 * you are melded into the eidolon"*. O invocador não é alvo enquanto está lá
 * dentro — perguntar seria oferecer uma escolha que a regra não dá, e a
 * resposta certa já é a única que existe. O dano, a salvaguarda e o efeito vão
 * para o eidolon porque é dele a token e são dele os atributos.
 */
export function parPergunta(par) {
  return !!par && par.modo !== MODO_EIDOLON;
}

/**
 * FUNDIR-SE NO EIDOLON — a mesma máquina, com os papéis trocados.
 *
 * *"You Manifest your Eidolon, but instead of summoning them into an adjacent
 * open space, you become them."* Quem fica com a token é o EIDOLON; quem some é
 * o invocador. É por isso que a chamada abaixo parece invertida e não está: o
 * primeiro argumento é sempre quem fica, o segundo sempre quem é escondido.
 */
export function fundir(invocador, eidolon) {
  return montar(eidolon, invocador, { modo: MODO_EIDOLON });
}

// ══ montar e desmontar ════════════════════════════════════════════════════

const tokenDe = (ator) => ator?.getActiveTokens?.(true, false)?.[0] ?? null;

/**
 * O efeito "montado".
 *
 * Construído aqui porque o Pathfinder não publica nenhum — e ele carrega uma
 * regra de verdade, não só o slug: *"You take a –2 circumstance penalty to
 * Reflex saves while mounted"* (Player Core pg. 437). Era penalidade que
 * ninguém aplicava, e agora aplica sozinha.
 */
function efeitoMontado(montaria, modo = MODO_MONTARIA) {
  const eidolon = modo === MODO_EIDOLON;
  const slug = eidolon ? SLUG_FUNDIDO
    : (setting(SETTINGS.MOUNTED_SLUG, SLUG_MONTADO) || SLUG_MONTADO);
  return {
    name: t(eidolon ? "Mounted.MeldEffectName" : "Mounted.EffectName",
      { nome: montaria?.name ?? "?" }),
    type: "effect",
    // A arte própria vem primeiro. O retrato da montaria é bonito e diz a
    // coisa errada: no HUD ele fica idêntico ao token do bicho, e o que a
    // linha precisa dizer é "vocês dois estão numa token só", não "existe um
    // cavalo". Sem a arte instalada, o retrato ainda é melhor que o genérico.
    img: (eidolon ? ARTE_FUNDIDO : ARTE_MONTADO)
      ?? montaria?.img ?? "icons/svg/mystery-man.svg",
    system: {
      description: { value: `<p>${t(eidolon ? "Mounted.MeldEffectText" : "Mounted.EffectText",
        { nome: montaria?.name ?? "?" })}</p>` },
      duration: { value: -1, unit: "unlimited", expiry: null, sustained: false },
      start: { value: game.time.worldTime, initiative: game.combat?.combatant?.initiative ?? null },
      tokenIcon: { show: true },
      unidentified: false,
      traits: { value: [], rarity: "common" },
      level: { value: 1 },
      slug,
      // −2 em Reflexos é do cavaleiro montado. Fundir-se no eidolon não tem
      // penalidade nenhuma: quem rola já é o eidolon, com os atributos dele.
      rules: eidolon ? [] : [
        { key: "FlatModifier", selector: "reflex", type: "circumstance", value: -2,
          label: "TROVADOR-ASSISTANT.Mounted.ReflexPenalty" },
      ],
    },
  };
}

/**
 * MONTAR. Executado pelo GM eleito — esconder token e mexer em duas fichas não
 * é coisa que um jogador possa fazer sozinho.
 */
export async function montar(cavaleiro, montaria, { modo = MODO_MONTARIA } = {}) {
  if (!cavaleiro || !montaria) return { ok: false, motivo: t("Mounted.Missing") };
  if (cavaleiro === montaria) return { ok: false, motivo: t("Mounted.Same") };
  if (montariaDe(cavaleiro)) return { ok: false, motivo: t("Mounted.Already") };

  const tkCav = tokenDe(cavaleiro);
  const tkMon = tokenDe(montaria);
  if (!tkCav) return { ok: false, motivo: t("Mounted.NoRiderToken", { nome: cavaleiro.name }) };
  if (!tkMon) return { ok: false, motivo: t("Mounted.NoMountToken", { nome: montaria.name }) };

  // A token que fica vai para onde o bicho estava: é de lá que o par enxerga e
  // ataca, e é lá que o bicho reaparece ao desmontar.
  const posBicho = { x: tkMon.document.x, y: tkMon.document.y };
  const posCavaleiro = { x: tkCav.document.x, y: tkCav.document.y };

  // ESCONDER DE VERDADE. `hidden` sozinho tira a token dos jogadores, mas o
  // mestre continua vendo um fantasma translúcido por cima da token montada —
  // era exatamente a queixa do Will. `alpha: 0` apaga o desenho para todo
  // mundo, mestre incluído; a opacidade anterior fica guardada no registro e
  // volta ao desmontar, porque quem pinta uma token a 0.6 quer ela a 0.6.
  await tkCav.document.update({ ...posBicho }, { [FLAG_SCOPE]: { bypass: true } });
  const ocultacao = await esconder(tkMon);

  await cavaleiro.createEmbeddedDocuments("Item", [efeitoMontado(montaria, modo)],
    { [FLAG_SCOPE]: { bypass: true } });

  await cavaleiro.update({
    [`flags.${FLAG_SCOPE}.montado`]: {
      montariaUuid: montaria.uuid,
      tokenMontariaId: tkMon.id,
      cenaId: canvas?.scene?.id ?? null,
      posAnterior: posCavaleiro,
      ocultacao,
      // Mantido só para os pares montados por versões anteriores.
      alphaAnterior: ocultacao.alpha,
      modo,
      quando: game.time.worldTime,
    },
  });
  await montaria.update({ [`flags.${FLAG_SCOPE}.carregando`]: cavaleiro.uuid });

  log.info(`${cavaleiro.name} montou ${montaria.name}; token do bicho escondida`);
  return { ok: true, cavaleiro, montaria };
}

/**
 * DESMONTAR.
 *
 * O bicho reaparece ONDE A TOKEN MONTADA está, não onde ele foi escondido: o
 * par andou pelo mapa, e devolver o cavalo ao ponto de partida seria
 * teletransporte. O cavaleiro é que dá um passo para o lado.
 */
export async function desmontar(ator) {
  const par = parDe(ator);
  if (!par) return { ok: false, motivo: t("Mounted.NotMounted") };
  const { cavaleiro, montaria } = par;

  const registro = montariaDe(cavaleiro);
  const ocultacao = registro?.ocultacao ?? { alpha: registro?.alphaAnterior ?? 1 };

  const tkCav = tokenDe(cavaleiro);
  const tkMon = canvas?.tokens?.get(registro?.tokenMontariaId)
             ?? montaria.getActiveTokens?.(false, false)?.[0] ?? null;

  if (tkMon && tkCav) {
    const passo = canvas?.grid?.size ?? 100;
    await revelar(tkMon, ocultacao, { x: tkCav.document.x, y: tkCav.document.y });
    // O cavaleiro sai para um quadrado ao lado, como manda a ação Montar
    // ("moving off the mount into a space adjacent to it").
    await tkCav.document.update({ x: tkCav.document.x + passo },
      { [FLAG_SCOPE]: { bypass: true } });
  } else if (tkMon) {
    await revelar(tkMon, ocultacao);
  }

  const slug = registro?.modo === MODO_EIDOLON ? SLUG_FUNDIDO
    : (setting(SETTINGS.MOUNTED_SLUG, SLUG_MONTADO) || SLUG_MONTADO);
  const efeitos = (cavaleiro.itemTypes?.effect ?? []).filter((e) => (e.slug ?? e.system?.slug) === slug);
  if (efeitos.length) {
    await cavaleiro.deleteEmbeddedDocuments("Item", efeitos.map((e) => e.id),
      { [FLAG_SCOPE]: { bypass: true } });
  }

  await cavaleiro.update({ [`flags.${FLAG_SCOPE}`]: { montado: apagar() } });
  await montaria.update({ [`flags.${FLAG_SCOPE}`]: { carregando: apagar() } });

  log.info(`${cavaleiro.name} desmontou de ${montaria.name}`);
  return { ok: true, cavaleiro, montaria };
}

// ══ o pop-up ══════════════════════════════════════════════════════════════

/**
 * "Quem leva isto?" — o pop-up que o Will pediu, um só para os três casos.
 *
 * `permitirAmbos` existe porque nem todo acerto escolhe um só: uma bola de
 * fogo pega cavalo e cavaleiro, e o dano dela tem de resolver contra os dois.
 * Quando o par leva "ambos", cada um recebe a ROLAGEM INTEIRA e passa pelo
 * IWR dele — é a mesma razão de interceptar antes do cálculo, não depois.
 *
 * @returns {Promise<Actor[]|null>} os escolhidos, ou null se cancelou.
 */
export async function perguntarQuem(par, { titulo, texto, permitirAmbos = false, padrao = null } = {}) {
  const { cavaleiro, montaria } = par;
  const botoes = [
    { action: "cavaleiro", label: cavaleiro.name, icon: "fa-solid fa-user",
      default: padrao !== montaria },
    { action: "montaria", label: montaria.name, icon: "fa-solid fa-horse",
      default: padrao === montaria },
  ];
  if (permitirAmbos) {
    botoes.push({ action: "ambos", label: t("Mounted.Both"), icon: "fa-solid fa-users" });
  }

  const escolha = await foundry.applications.api.DialogV2.wait({
    window: { title: titulo ?? t("Mounted.WhoTitle"), icon: "fa-solid fa-horse" },
    classes: ["trovador-assistant"],
    content: `<p class="ta-motivo">${texto ?? ""}</p>`,
    buttons: botoes,
    rejectClose: false,
  }).catch(() => null);

  if (!escolha) return null;
  if (escolha === "ambos") return [cavaleiro, montaria];
  return [escolha === "montaria" ? montaria : cavaleiro];
}

// ══ interceptação 1: DANO ═════════════════════════════════════════════════

/**
 * O dano é interceptado em `applyDamage`, e não na escrita dos PV, e a
 * diferença importa muito.
 *
 * Se eu esperasse a escrita dos pontos de vida, o número que chega JÁ PASSOU
 * pelo IWR de quem estava na token — então mandá-lo para o outro aplicaria as
 * resistências do cavalo no cavaleiro. Interceptando antes, quem escolhe recebe
 * a rolagem inteira e o sistema calcula o IWR DELE. É a diferença entre um
 * atalho e a regra.
 *
 * Embrulhar um método do sistema é invasivo, então: libWrapper quando existir,
 * e um remendo guardado quando não. O remendo chama sempre o original.
 */
function envolverDano() {
  const classe = CONFIG.Actor?.documentClass;
  const proto = classe?.prototype;
  if (typeof proto?.applyDamage !== "function") {
    log.warn("applyDamage não encontrado — o desvio de dano montado não vai funcionar");
    return;
  }

  const desviar = async function (original, params) {
    if (roteando || !setting(SETTINGS.MOUNTED_PROMPT_DAMAGE, true)) return original(params);
    const par = parDe(this);
    // Fundido no eidolon não pergunta: o invocador não é alvo separado.
    if (!parPergunta(par)) return original(params);
    // Cura não se divide: quem foi curado foi curado.
    const bruto = params?.damage;
    const negativo = typeof bruto === "number" ? bruto < 0 : (bruto?.total ?? 0) < 0;
    if (negativo) return original(params);

    const quanto = typeof bruto === "number" ? bruto : (bruto?.total ?? "?");
    const escolhidos = await perguntarQuem(par, {
      titulo: t("Mounted.DamageTitle"),
      texto: t("Mounted.DamageText", { n: quanto, nome: this.name }),
      permitirAmbos: true,
      padrao: this,
    });
    if (!escolhidos) {
      log.info("dano montado cancelado — nada foi aplicado");
      return this;
    }

    // Um só, e é quem já ia levar: deixa o sistema seguir intocado.
    if (escolhidos.length === 1 && escolhidos[0] === this) return original(params);

    roteando = true;
    try {
      let devolver = this;
      for (const alvo of escolhidos) {
        if (alvo === this) {
          devolver = (await original(params)) ?? this;
          continue;
        }
        const tk = alvo.getActiveTokens?.(true, true)?.[0] ?? params?.token ?? null;
        log.info(`dano ${escolhidos.length > 1 ? "duplicado" : "desviado"} de ${this.name} para ${alvo.name}`);
        const r = await alvo.applyDamage({ ...params, token: tk });
        if (escolhidos.length === 1) devolver = r ?? this;
      }
      return devolver;
    } finally { roteando = false; }
  };

  // O CAMINHO DO libWrapper TEM DE SER GLOBAL, e esta linha me custou uma
  // versão inteira na mesa do Will.
  //
  // Eu passava `${classe.name}.prototype.applyDamage`. Parece razoável e é
  // errado por dois motivos: o libWrapper resolve o caminho a partir do escopo
  // GLOBAL, e `ActorPF2e` não é global; e o pacote do Pathfinder é MINIFICADO,
  // então `classe.name` nem sequer é "ActorPF2e" — é uma letra. O registro
  // levantava erro, o erro subia pelo `activate()` inteiro, e tudo que vinha
  // DEPOIS dele simplesmente não acontecia: os handlers de socket da montaria e
  // — pior — o `registrarBloqueios`, que é quem faz a imunidade impedir alguma
  // coisa. Uma sessão inteira rodou sem bloqueio de imunidade por causa disto.
  //
  // `CONFIG.Actor.documentClass` é global, estável, e é o que o próprio
  // libWrapper documenta para documentos.
  if (globalThis.libWrapper?.register) {
    try {
      libWrapper.register("trovador-assistant",
        "CONFIG.Actor.documentClass.prototype.applyDamage",
        function (wrapped, params) { return desviar.call(this, wrapped.bind(this), params); },
        "MIXED");
      log.debug("desvio de dano montado registrado via libWrapper");
      return;
    } catch (err) {
      log.warn("libWrapper recusou o registro; caindo no remendo direto:", err?.message ?? err);
    }
  }

  const original = proto.applyDamage;
  proto.applyDamage = function (params) {
    return desviar.call(this, (p) => original.call(this, p), params);
  };
  log.debug("desvio de dano montado registrado (remendo direto)");
}

// ══ interceptação 2: EFEITOS E CONDIÇÕES ══════════════════════════════════

/**
 * Efeito ou condição caindo na token montada.
 *
 * Interceptado em `preCreateItem`, que é cancelável. O `bypass` é obrigatório:
 * sem ele, o próprio efeito de "montado" que a função `montar` cria dispararia
 * o pop-up perguntando em quem ele deve cair.
 */
function registrarEfeitos() {
  Hooks.on("preCreateItem", (item, _dados, opcoes) => {
    if (roteando) return true;
    if (opcoes?.[FLAG_SCOPE]?.bypass) return true;
    if (!setting(SETTINGS.MOUNTED_PROMPT_EFFECTS, true)) return true;
    if (!["effect", "condition"].includes(item?.type)) return true;

    const ator = item.parent;
    const par = ator ? parDe(ator) : null;
    if (!parPergunta(par)) return true;

    // Os efeitos que marcam o próprio par nunca perguntam nada sobre si mesmos.
    const slug = setting(SETTINGS.MOUNTED_SLUG, SLUG_MONTADO) || SLUG_MONTADO;
    const meu = item.slug ?? item.system?.slug;
    if (meu === slug || meu === SLUG_FUNDIDO) return true;

    // Cancelar aqui e recriar depois é o único caminho: o gancho é síncrono e
    // a pergunta não é.
    (async () => {
      const escolhidos = await perguntarQuem(par, {
        titulo: t("Mounted.EffectTitle"),
        texto: t("Mounted.EffectText2", { efeito: item.name, nome: ator.name }),
        permitirAmbos: true,
        padrao: ator,
      });
      if (!escolhidos) { log.info(`"${item.name}" cancelado no par montado`); return; }
      roteando = true;
      try {
        const fonte = item.toObject();
        fonte._id = null;
        for (const destino of escolhidos) {
          await destino.createEmbeddedDocuments("Item", [fonte],
            { [FLAG_SCOPE]: { bypass: true } });
        }
        log.info(`"${item.name}" aplicado em ${escolhidos.map((a) => a.name).join(", ")}`);
      } catch (err) {
        log.error(`aplicar "${item.name}" no par montado:`, err?.message ?? err);
      } finally { roteando = false; }
    })();

    return false;   // o original não entra; o que vale é a escolha
  });
}

// ══ interceptação 3: SALVAGUARDAS ═════════════════════════════════════════

/**
 * Salvaguarda de um dos dois → oferece rolar para o outro.
 *
 * Aqui a interceptação é DEPOIS, não antes, e é decisão consciente. A rolagem
 * de salvaguarda sai de meia dúzia de caminhos diferentes (botão do card, ficha,
 * macro, outro módulo) e não há um ponto único para embrulhar sem entrar fundo
 * no sistema. Perguntar depois é menos elegante e muito mais confiável — e o
 * resultado prático é o mesmo: os dois rolam.
 *
 * Também há o botão no painel, para quando a pessoa quiser os dois de saída.
 */
/** Opção de rolagem que marca o save rolado PELA oferta do par (não oferece de volta). */
const MARCA_PAR = "trovador-assistant:par-montado";
/** Mensagens já tratadas (a mesma mensagem não pergunta duas vezes). */
const vistas = new Set();

/** Este cliente é quem pergunta? O jogador dono on-line; sem ele, o Mestre ativo. */
function souQuemPergunta(ator) {
  const jogadores = game.users.filter((u) => u.active && !u.isGM && ator.testUserPermission(u, "OWNER"));
  if (jogadores.length) return jogadores.some((u) => u.isSelf);
  return game.users.activeGM?.isSelf ?? false;
}

function registrarSalvaguardas() {
  Hooks.on("createChatMessage", async (msg) => {
    try {
      if (!setting(SETTINGS.MOUNTED_PROMPT_SAVES, true)) return;
      const ctx = msg?.flags?.pf2e?.context ?? {};
      if (ctx.type !== "saving-throw") return;

      // A rolagem que ESTA oferta disparou não oferece de volta. Era o laço da
      // mesa de 2026-10-22: Rih'la rolava → perguntava pelo Kesh → o save do
      // Kesh perguntava pela Rih'la → e assim por diante.
      if ((ctx.options ?? []).includes(MARCA_PAR)) return;
      if (vistas.has(msg.id)) return;
      vistas.add(msg.id);

      const ator = msg.actor ?? ChatMessage.getSpeakerActor?.(msg.speaker ?? {});
      const par = ator ? parDe(ator) : null;
      if (!parPergunta(par)) return;
      // UM cliente pergunta: o jogador dono que está on-line; sem ele, o Mestre
      // ativo. `isOwner` sozinho fazia o Mestre E o jogador (e cada janela de
      // Mestre aberta) perguntarem juntos.
      if (!souQuemPergunta(ator)) return;

      const outro = ator === par.cavaleiro ? par.montaria : par.cavaleiro;
      const tipo = (ctx.domains ?? []).find((d) => ["fortitude", "reflex", "will"].includes(d))
                ?? ctx.statistic ?? null;
      if (!tipo) return;

      const querer = await foundry.applications.api.DialogV2.confirm({
        window: { title: t("Mounted.SaveTitle"), icon: "fa-solid fa-horse" },
        classes: ["trovador-assistant"],
        content: `<p>${t("Mounted.SaveText", {
          quem: ator.name, outro: outro.name, tipo: rotulo(`PF2E.Saves${tipo[0].toUpperCase()}${tipo.slice(1)}`, tipo),
        })}</p>`,
        rejectClose: false,
      }).catch(() => false);
      if (!querer) return;

      await rolarSalvaguarda(outro, tipo, { dc: ctx.dc ?? null, marcar: true });
    } catch (err) {
      log.debug("oferta de salvaguarda do par falhou:", err?.message ?? err);
    }
  });
}

/** Rola uma salvaguarda nominal deste ator. Usado pela oferta e pelo painel. */
export async function rolarSalvaguarda(ator, tipo, { dc = null, marcar = true } = {}) {
  try {
    const stat = ator?.saves?.[tipo] ?? ator?.getStatistic?.(tipo) ?? null;
    if (!stat?.roll) { log.warn(`${ator?.name} não tem a salvaguarda "${tipo}"`); return null; }
    return await stat.roll({ ...(dc ? { dc } : {}), ...(marcar ? { extraRollOptions: [MARCA_PAR] } : {}) });
  } catch (err) {
    log.error(`salvaguarda ${tipo} de ${ator?.name}:`, err?.message ?? err);
    return null;
  }
}

// ══ manutenção ════════════════════════════════════════════════════════════

function registrarManutencao() {
  /**
   * A token escondida anda junto.
   *
   * Sem isto, desmontar devolveria o cavalo ao ponto onde o par montou, e o
   * grupo atravessaria o mapa com um cavalo invisível parado lá atrás. É o tipo
   * de coisa que ninguém nota até desmontar do outro lado do vale.
   */
  Hooks.on("updateToken", async (tokenDoc, mudanca, opcoes) => {
    if (!souOGmEleito() || opcoes?.[FLAG_SCOPE]?.bypass) return;
    if (mudanca?.x === undefined && mudanca?.y === undefined) return;
    const reg = montariaDe(tokenDoc?.actor);
    if (!reg) return;
    const tkMon = canvas?.tokens?.get(reg.tokenMontariaId);
    if (!tkMon) return;
    await tkMon.document.update(
      { x: tokenDoc.x, y: tokenDoc.y },
      { [FLAG_SCOPE]: { bypass: true } });
  });

  /**
   * Montaria caída desmonta sozinha. A regra não diz isso com essas palavras,
   * mas um cavalo inconsciente não está carregando ninguém, e deixar o par
   * montado num cadáver seria pior que qualquer aproximação.
   */
  Hooks.on("updateActor", async (ator, mudanca) => {
    if (!souOGmEleito() || !setting(SETTINGS.AUTO_DISMOUNT, true)) return;
    const pv = mudanca?.system?.attributes?.hp?.value;
    if (pv === undefined || pv > 0) return;
    if (!cavaleiroDe(ator)) return;
    log.info(`${ator.name} caiu carregando alguém — desmontando`);
    await desmontar(ator);
    ui.notifications?.warn(t("Mounted.AutoDismount", { nome: ator.name }));
  });
}

// ══ socket e arranque ═════════════════════════════════════════════════════

export function registrarMontaria() {
  envolverDano();
  registrarEfeitos();
  registrarSalvaguardas();
  registrarManutencao();

  SocketBridge.register("montaria.montar", async (p) => {
    const cav = await fromUuid(p.cavaleiroUuid);
    const mon = await fromUuid(p.montariaUuid);
    return montar(cav, mon, { modo: p.modo ?? MODO_MONTARIA });
  });
  SocketBridge.register("montaria.desmontar", async (p) => {
    const ator = await fromUuid(p.atorUuid);
    return desmontar(ator);
  });

  log.debug("montaria armada (dano, efeitos, salvaguardas, manutenção)");
}

/** Retrato para o painel desenhar sem repetir lógica. */
export function panoramaMontaria(ator) {
  const par = parDe(ator);
  const sugestao = vinculoComPapel(ator, "mount", "companion");
  const dono = donoDe(ator);
  return {
    montado: !!par,
    par,
    /** Sou eu quem cavalga, ou sou eu quem é cavalgado? */
    souCavaleiro: par ? par.cavaleiro === ator : false,
    /** A montaria mais provável, vinda dos vínculos — para o botão já vir pronto. */
    sugestao: sugestao?.ator ?? null,
    donoDisto: dono,
  };
}
