/**
 * TROVADOR ASSISTANT — bateria do JOGADOR.
 *
 * ╔══════════════════════════════════════════════════════════════════════╗
 * ║  Cole no console (F12) do cliente de um JOGADOR — não o do Mestre.   ║
 * ║  Depois rode:   await TJ.tudo()                                      ║
 * ╚══════════════════════════════════════════════════════════════════════╝
 *
 * POR QUE ESTE ARQUIVO EXISTE, separado do TESTE.js.
 *
 * Tudo que este módulo fez até hoje foi testado pelo Mestre, e o Mestre é o
 * usuário FÁCIL: ele enxerga todos os tokens, pode escrever em qualquer ficha,
 * vê todas as CDs e tem o painel do menu à esquerda. O jogador não tem nada
 * disso. As três coisas que podem estar quebradas para ele e passariam
 * despercebidas para sempre:
 *
 *   1. PERMISSÃO — aplicar uma imunidade num aliado, ou uma condição num
 *      inimigo, é escrever numa ficha que não é dele. Isso viaja pelo socketlib
 *      até o Mestre. Sem socketlib, ou sem Mestre conectado, falha — e falha
 *      quieto, que é o pior jeito de falhar.
 *   2. VAZAMENTO — a lista de alvos não pode mostrar um token que o jogador não
 *      enxerga, nem a CD de um inimigo. O módulo entregaria informação que o
 *      Mestre está escondendo.
 *   3. ACESSO — os botões que abrem o painel existem para ele?
 *
 * SEGURANÇA. `TJ.tudo()` não escreve em ficha nenhuma e não mexe no relógio da
 * campanha. A única coisa que ele MEXE é abrir a janela do Assistant, que é
 * parte do que ele precisa conferir. A bateria que escreve de verdade é
 * separada, e você a chama de propósito.
 */

(() => {
  const MOD = "trovador-assistant";
  const api = () => game.modules.get(MOD)?.api ?? null;

  let falhas = 0, avisos = 0, limites = [];
  const linhas = [];

  const titulo = (txt) => console.log(`%c\n▸ ${txt}`, "font-weight:bold;color:#f4922e;font-size:13px");
  const ok = (desc, cond, detalhe = null) => {
    if (!cond) falhas++;
    linhas.push(`${cond ? "ok" : "FALHA"} — ${desc}${cond || !detalhe ? "" : ` (${detalhe})`}`);
    console.log(`%c${cond ? "ok   " : "FALHA"}%c ${desc}${cond || !detalhe ? "" : ` → ${detalhe}`}`,
      `color:${cond ? "#4f9d69" : "#a33a3a"};font-weight:bold`, "color:inherit");
    return cond;
  };
  const nota = (txt) => { avisos++; linhas.push(`nota — ${txt}`); console.log(`%c  ↳ ${txt}`, "color:#b9a8c4"); };
  /** Um LIMITE não é defeito: é o módulo esbarrando em algo do Foundry ou da mesa. */
  const limite = (txt) => { limites.push(txt); console.log(`%c  ⚑ LIMITE: ${txt}`, "color:#e08a2e;font-weight:bold"); };

  const meuAtor = () =>
    canvas?.tokens?.controlled?.[0]?.actor
    ?? game.user?.character
    ?? game.actors.filter((a) => a.isOwner && a.type === "character")[0]
    ?? null;

  const T = {};

  // ══ 1. ambiente ═══════════════════════════════════════════════════════
  T.ambiente = () => {
    titulo("1. ambiente");
    const mod = game.modules.get(MOD);
    ok("o módulo está ligado", mod?.active === true);
    console.log(`     versão: ${mod?.version} · Foundry ${game.version} · PF2e ${game.system.version}`);
    ok("a API do módulo respondeu", !!api());
    ok("o adaptador de sistema está ativo", !!api()?.adapter,
      api()?.inert ? "o módulo está INERTE — nenhum adaptador cobre este sistema" : null);
    ok("você NÃO é o Mestre (senão este teste não testa nada)", game.user.isGM === false,
      game.user.isGM ? "rode no cliente de um jogador" : null);

    // O ponto mais importante desta seção. Um jogador não escreve na ficha do
    // aliado: quem escreve é o Mestre, e o pedido viaja pelo socketlib.
    const temSocketlib = !!globalThis.socketlib && game.modules.get("socketlib")?.active;
    ok("socketlib presente e ativo", !!temSocketlib);
    if (!temSocketlib) {
      limite("sem socketlib, você não consegue aplicar nada em quem não é seu. " +
             "O módulo vai avisar, mas nada acontece.");
    }
    const mestre = game.users?.activeGM ?? null;
    ok("há um Mestre conectado agora", !!mestre, mestre ? null : "ninguém para executar as escritas");
    if (!mestre) limite("sem Mestre conectado, imunidades e condições em outras fichas não entram.");
    return true;
  };

  // ══ 2. acesso ao painel ═══════════════════════════════════════════════
  T.entradas = () => {
    titulo("2. os caminhos até o painel");
    const ator = meuAtor();
    if (!ator) return ok("achei um personagem seu", false, "selecione seu token ou defina seu personagem");
    console.log(`     personagem: ${ator.name}`);

    // a) botão na ficha
    //
    // DEFEITO CORRIGIDO ANTES DE ESTE ARQUIVO SAIR DAQUI: eu procurava a ficha
    // só em `ui.windows`, que no Foundry 13+ guarda apenas as janelas do
    // ApplicationV2 ANTIGO. As fichas do Pathfinder 2e migraram, e vivem em
    // `foundry.applications.instances`. Procurar num lugar só faria o teste
    // dizer "não achei a ficha" com a ficha aberta na tela — e o jogador
    // reportaria um defeito que não existe.
    const janelas = [
      ...Object.values(ui.windows ?? {}),
      ...(foundry.applications?.instances?.values?.() ?? []),
    ];
    const ficha = janelas.find((w) => w?.document === ator || w?.actor === ator);
    if (ficha?.element) {
      const raiz = ficha.element instanceof HTMLElement ? ficha.element : ficha.element[0];
      const botao = raiz?.querySelector?.(".trovador-assistant-open");
      ok("botão 'Assistant' no cabeçalho da ficha", !!botao,
        botao ? null : "abra a ficha e rode de novo");
      if (botao) {
        ok("…com o NOME escrito, não só o ícone", !!botao.querySelector("span"));
        const vizinho = raiz.querySelector(".trovador-shapeshift-open");
        if (vizinho) nota("o botão do Shapeshift está ao lado — confira se parecem do mesmo módulo.");
      }
    } else {
      nota("nenhuma ficha sua aberta; abra a sua e rode TJ.entradas() de novo.");
      console.log(`     (janelas abertas agora: ${janelas.length})`);
    }

    // b) o painel do Mestre NÃO pode aparecer para jogador
    const grupos = ui.controls?.controls ?? {};
    const lista = Array.isArray(grupos) ? grupos : Object.values(grupos);
    const achouGM = lista.some((g) => {
      const fs = Array.isArray(g?.tools) ? g.tools : Object.values(g?.tools ?? {});
      return fs.some((f) => f?.name === "trovador-assistant");
    });
    ok("o painel do MESTRE não aparece para você", achouGM === false,
      achouGM ? "apareceu — é vazamento de ferramenta do Mestre" : null);

    // c) abrir de fato
    try {
      const painel = api()?.open?.(ator);
      ok("o painel ABRE pelo seu personagem", !!painel);
      if (painel?.naParty) nota("abriu em MODO EXPLORAÇÃO (pelo token do grupo).");
    } catch (err) {
      ok("o painel ABRE pelo seu personagem", false, err?.message ?? String(err));
    }
    return true;
  };

  // ══ 3. o que você pode fazer ══════════════════════════════════════════
  T.catalogo = () => {
    titulo("3. o que o catálogo oferece a você");
    const ator = meuAtor(); if (!ator) return false;
    const ad = api().adapter;
    const todas = api().catalog.paraAtor(ator, ad);
    const podem = todas.filter((x) => x.ok);

    console.table(todas.map(({ spec, ok: pode, faltando }) => ({
      ação: game.i18n.localize(spec.label),
      pode: pode ? "sim" : "não",
      "o que falta": (faltando ?? []).map((r) => game.i18n.localize(r.label)).join(" · ") || "—",
    })));

    ok("o catálogo carregou", todas.length > 0, `${todas.length} entradas`);
    ok("você pode fazer pelo menos uma coisa", podem.length > 0,
      podem.length ? null : "nenhuma ação disponível — confira se seu personagem tem feats/magias do catálogo");
    console.log(`     ${podem.length} de ${todas.length} disponíveis para ${ator.name}`);
    if (podem.length === todas.length && todas.length > 3) {
      nota("TODAS estão disponíveis — desconfie: os requisitos podem não estar sendo avaliados.");
    }
    return true;
  };

  // ══ 4. alvos, e o que eles revelam ════════════════════════════════════
  T.alvos = (idDaAcao) => {
    titulo("4. lista de alvos (e o que ela entrega de graça)");
    const ator = meuAtor(); if (!ator) return false;
    const ad = api().adapter;
    const tk = canvas?.tokens?.controlled?.[0] ?? ad.tokensOf?.(ator)?.[0] ?? null;

    const escolhida = idDaAcao
      ? api().catalog.obter(idDaAcao)
      : api().catalog.paraAtor(ator, ad).find((x) => x.ok)?.spec;
    if (!escolhida) return ok("achei uma ação para testar", false, "passe o id: TJ.alvos('treat-wounds')");
    console.log(`     ação: ${game.i18n.localize(escolhida.label)}`);

    let r = null;
    try {
      r = tk
        ? api().targets.resolve(tk, escolhida.targeting, { spec: escolhida })
        : null;
    } catch (err) {
      return ok("a lista de alvos foi montada", false, err?.message ?? String(err));
    }
    if (!r) {
      nota("você não tem token nesta cena — é o caso do modo exploração. Rode TJ.exploracao().");
      return true;
    }

    console.table(r.candidatos.map((c) => ({
      alvo: c.name,
      distância: c.isSelf ? "você" : c.distance,
      estado: c.status,
      "bloqueado": c.blocked ? "sim" : "não",
      motivo: c.reason ?? "—",
    })));
    ok("a lista de alvos foi montada", true);

    // VAZAMENTO — o teste que só o cliente do jogador consegue fazer.
    const invisiveis = r.candidatos.filter((c) => {
      const t = canvas.tokens.get(c.tokenId);
      return t && t.visible === false && !game.user.targets.has(t) && !t.isOwner;
    });
    ok("nenhum token que você NÃO enxerga apareceu na lista", invisiveis.length === 0,
      invisiveis.map((c) => c.name).join(", "));
    if (invisiveis.length) {
      limite("a lista está entregando posição de token escondido. Avise o Will IMEDIATAMENTE.");
    }
    return true;
  };

  // ══ 5. o segredo da CD ════════════════════════════════════════════════
  T.cd = () => {
    titulo("5. a CD não pode aparecer para você");
    const ator = meuAtor(); if (!ator) return false;
    const ad = api().adapter;

    const ofensivas = ["demoralize", "trip", "shove", "grapple", "disarm", "reposition", "bon-mot"]
      .map((id) => api().catalog.obter(id)).filter((s) => s?.resolution?.dc);
    if (!ofensivas.length) return ok("achei ações com CD", false, "catálogo sem manobras");

    // O painel esconde o número de quem não é Mestre. Confirmo as duas pontas:
    // o número EXISTE (senão a ação não saberia contra o quê rolar) e o painel
    // NÃO o exibe.
    ok("você não é Mestre, logo o painel deve mostrar 'CD ?'", game.user.isGM === false);

    const inimigo = canvas?.tokens?.placeables?.find(
      (t) => t.actor && !ad.isAlly(ator, t.actor) && t.actor !== ator);
    if (!inimigo) {
      nota("nenhum inimigo na cena; abra o painel com um inimigo por perto e confira com o olho: " +
           "cada linha tem de mostrar 'CD ?', nunca um número.");
      return true;
    }
    const valor = ad.targetDC?.(inimigo.actor, ofensivas[0].resolution.dc);
    console.log(`     (só para este teste) CD de ${inimigo.name}: ${valor ?? "não resolveu"}`);
    nota("ABRA O PAINEL e olhe a linha desse inimigo: tem de dizer 'CD ?'. " +
         "Se aparecer o número, é defeito e o Will precisa saber.");
    return true;
  };

  // ══ 6. exploração ═════════════════════════════════════════════════════
  T.exploracao = () => {
    titulo("6. modo exploração (token do grupo)");
    const ator = meuAtor(); if (!ator) return false;
    const ad = api().adapter;
    const meuToken = ad.tokensOf?.(ator)?.[0] ?? null;
    const daParty = ad.partyToken?.(ator) ?? null;

    console.log(`     seu token nesta cena: ${meuToken?.name ?? "NENHUM"}`);
    console.log(`     token do grupo nesta cena: ${daParty?.name ?? "NENHUM"}`);

    if (meuToken) {
      nota("você tem token próprio aqui, então o modo exploração não se aplica nesta cena. " +
           "Para testá-lo, peça ao Will a cena regional, onde só o token do grupo existe.");
      return true;
    }
    if (!daParty) {
      nota("sem token seu e sem token do grupo: o painel vai dizer que não há token, e está certo.");
      return true;
    }
    const membros = ad.partyMembers?.(ator) ?? [];
    ok("o grupo foi encontrado", membros.length > 0, `${membros.length} membros`);
    ok("o painel abre pelo token do grupo", !!api().open?.(ator));
    T.exploracaoCrua();
    nota("no painel: o cabeçalho tem de mostrar SEU nome com a etiqueta de exploração, " +
         "e cada companheiro tem de aparecer como 'adjacente' em vez de uma distância.");
    return true;
  };

  /**
   * O caminho de exploração SEM depender da cena.
   *
   * `TJ.exploracao()` acima só testa o modo quando a cena colabora: o
   * personagem não pode ter token nela. Isso é raro e não se monta de propósito
   * — na primeira rodada desta bateria (28/09) a cena regional tinha token de
   * todo mundo, e o modo exploração simplesmente não foi testado. Agora o
   * resolvedor é chamado direto pela API, e a cena deixa de ter voto.
   */
  T.exploracaoCrua = () => {
    const ator = meuAtor(); if (!ator) return false;
    const ad = api().adapter;
    const membros = ad.partyMembers?.(ator) ?? [];
    const spec = api().catalog.paraAtor(ator, ad).find((x) => x.ok)?.spec;
    if (!spec || !membros.length) return nota("sem grupo ou sem ação: pulei o teste cru de exploração.");
    if (typeof api().targets.resolveInParty !== "function") {
      return nota("este módulo é anterior à 1.4.2 e não expõe resolveInParty; pulei.");
    }
    try {
      const r = api().targets.resolveInParty(ator, membros, spec.targeting ?? {}, { spec });
      console.table(r.candidatos.map((c) => ({
        alvo: c.name, distância: c.isSelf ? "você" : c.distance,
        estado: c.status, bloqueado: c.blocked ? "sim" : "não",
      })));
      ok("o resolvedor de exploração devolveu o grupo inteiro",
        r.candidatos.length === membros.length, `${r.candidatos.length} de ${membros.length}`);
      ok("todos vieram como adjacentes (distância 0)",
        r.candidatos.every((c) => c.distance === 0 && c.naParty));
      ok("você está na lista, marcado como você mesmo",
        r.candidatos.some((c) => c.isSelf));
    } catch (err) {
      ok("o resolvedor de exploração respondeu", false, err?.message ?? String(err));
    }
    return true;
  };

  // ══ 7. a bateria que ESCREVE ══════════════════════════════════════════
  /**
   * O teste de permissão de verdade. Aplica uma imunidade num aliado que NÃO é
   * seu e confere se ela entrou. É aqui que o socketlib e o Mestre eleito são
   * postos à prova — e é a parte que nenhuma quantidade de teste do Mestre
   * consegue cobrir, porque ele sempre tem permissão.
   */
  T.escrita = async (nomeDoAliado) => {
    titulo("7. bateria que ESCREVE (permissão de jogador)");
    const ator = meuAtor(); if (!ator) return false;
    const ad = api().adapter, reg = api().cooldowns;

    const alvo = nomeDoAliado
      ? game.actors.getName(nomeDoAliado)
      : canvas.tokens.placeables.map((t) => t.actor)
          .find((a) => a && a !== ator && ad.isAlly(ator, a) && !a.isOwner);
    if (!alvo) {
      return ok("achei um aliado que NÃO é seu para testar", false,
        "passe o nome: TJ.escrita('Nome do Aliado')");
    }
    console.log(`%c     Vou aplicar e remover UMA imunidade de teste em ${alvo.name}.` +
      `\n     Ele não é seu — é exatamente esse o teste.`, "color:#e08a2e;font-weight:bold");
    ok(`${alvo.name} não é seu (o teste vale)`, alvo.isOwner === false,
      alvo.isOwner ? "é seu; o teste de permissão não prova nada assim" : null);

    const ver = () => reg.consultar("treat-wounds-immunity",
      { origem: ator, alvo, adaptador: ad }).ativo;
    const antes = ver();
    if (antes) {
      nota(`${alvo.name} já está imune ao Tratar Ferimentos; limpando antes de testar.`);
      await reg.limpar("treat-wounds-immunity", { origem: ator, alvo, adaptador: ad });
    }

    try {
      await reg.aplicar("treat-wounds-immunity",
        { origem: ator, alvo, adaptador: ad, inicioEm: api().time.now() });
      // A escrita vai pelo Mestre e volta pelo socket: dar um respiro evita um
      // falso negativo por corrida.
      await new Promise((r) => setTimeout(r, 400));
      const entrou = ver();
      ok("um jogador CONSEGUE aplicar imunidade num aliado que não é seu", entrou,
        entrou ? null : "não entrou — veja os avisos da seção 1");
      if (!entrou) limite("escritas em fichas de terceiros não estão chegando. É o limite mais grave.");

      if (entrou) {
        await reg.limpar("treat-wounds-immunity", { origem: ator, alvo, adaptador: ad });
        await new Promise((r) => setTimeout(r, 400));
        ok("…e consegue REMOVER de volta", ver() === false);
      }
    } catch (err) {
      ok("um jogador CONSEGUE aplicar imunidade num aliado que não é seu", false,
        err?.message ?? String(err));
      limite("a aplicação levantou erro — copie a linha vermelha do console para o Will.");
    }

    nota("o que este teste NÃO cobre e você tem de fazer com o olho: resolver de verdade " +
         "uma ação pelo painel, num aliado que não é seu, e ver a cura e a imunidade entrarem.");
    return true;
  };

  // ══ relatório ═════════════════════════════════════════════════════════
  T.relatorio = () => {
    const texto = [
      `TROVADOR ASSISTANT — relatório do jogador`,
      `módulo ${game.modules.get(MOD)?.version} · Foundry ${game.version} · PF2e ${game.system.version}`,
      `usuário: ${game.user.name} (Mestre: ${game.user.isGM}) · personagem: ${meuAtor()?.name ?? "?"}`,
      `cena: ${canvas?.scene?.name ?? "?"}`,
      ``,
      ...linhas,
      ``,
      limites.length ? `LIMITES ENCONTRADOS (${limites.length}):` : `Nenhum limite encontrado.`,
      ...limites.map((l) => `  ⚑ ${l}`),
      ``,
      `${falhas} falha(s), ${avisos} nota(s).`,
    ].join("\n");
    console.log(`%c\n${texto}\n`, "color:#f2ecf5;background:#2a1030;padding:8px");
    // Três caminhos para copiar, porque este é o passo final e não pode falhar
    // por causa de uma API renomeada: o do Foundry, o do navegador, e o aviso.
    let copiou = false;
    try { game.clipboard?.copyPlainText?.(texto); copiou = true; } catch { /* segue */ }
    if (!copiou) {
      try { navigator.clipboard?.writeText?.(texto); copiou = true; } catch { /* segue */ }
    }
    if (copiou) ui.notifications?.info("Relatório copiado — cole numa mensagem para o Will.");
    else console.log("%cSelecione o bloco roxo acima e copie à mão (Ctrl+C).", "color:#e08a2e;font-weight:bold");
    return texto;
  };

  T.ajuda = () => console.log(`%c
  await TJ.tudo()             a bateria toda (só leitura)
  await TJ.escrita()          a que testa PERMISSÃO — escreve num aliado que não é seu
  await TJ.escrita("Nome")    idem, escolhendo o aliado

  peças avulsas:
  TJ.ambiente()  TJ.entradas()  TJ.catalogo()
  TJ.alvos()     TJ.alvos("treat-wounds")
  TJ.cd()        TJ.exploracao()   TJ.exploracaoCrua()
  TJ.relatorio()              imprime e COPIA o resultado para mandar ao Will
`, "color:#b07de8");

  T.tudo = async (escrever = false) => {
    falhas = 0; avisos = 0; limites = []; linhas.length = 0;
    console.log("%c\nTROVADOR ASSISTANT — bateria do JOGADOR",
      "font-size:15px;font-weight:bold;color:#b07de8");
    T.ambiente(); T.entradas(); T.catalogo(); T.alvos(); T.cd(); T.exploracao();
    if (escrever) await T.escrita();
    else console.log("%c\n  A bateria de PERMISSÃO não rodou. Ela é a mais importante:" +
      "\n  await TJ.escrita()   — aplica e remove uma imunidade num aliado que não é seu.",
      "color:#e08a2e;font-weight:bold");
    titulo(falhas ? `${falhas} FALHA(S) · ${limites.length} limite(s)`
                  : `sem falhas · ${limites.length} limite(s) · ${avisos} nota(s)`);
    T.relatorio();
    return { falhas, avisos, limites };
  };

  globalThis.TJ = T;
  console.log("%c[TJ] pronto. Selecione seu token e rode:  await TJ.tudo()" +
    "\n     Depois, a mais importante:  await TJ.escrita()" +
    "\n     Comandos:  TJ.ajuda()",
    "color:#b07de8;font-size:14px;font-weight:bold");
})();
