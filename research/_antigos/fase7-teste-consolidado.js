/* ============================================================================
 * Trovador Assistant 0.9.0 — teste consolidado
 * ----------------------------------------------------------------------------
 * COLE NO CONSOLE (F12), com o CURANDEIRO selecionado, e rode:
 *
 *      await TA.tudo()
 *
 * SÓ LEITURA. Nada aqui escreve em ator nenhum.
 *
 * Por que consolidado: quatro versões se acumularam sem teste em mesa (0.6.0 a
 * 0.9.0). Em vez de quatro roteiros, este arquivo automatiza tudo o que dá para
 * automatizar e imprime OK/FALHA. No fim, `TA.manual()` lista o punhado de
 * coisas que só olho e clique resolvem.
 * ==========================================================================*/
(() => {
  const api = () => game.modules.get("trovador-assistant")?.api;
  const T = {};
  let falhas = 0;

  const ok = (desc, passou, detalhe = "") => {
    if (!passou) falhas++;
    console.log(`%c${passou ? "ok   " : "FALHA"} %c${desc}${passou || !detalhe ? "" : ` → ${detalhe}`}`,
      `color:${passou ? "#4f9d69" : "#a33a3a"};font-weight:bold`, "color:inherit");
    return passou;
  };
  const titulo = (s) => console.log(`%c\n── ${s} ${"─".repeat(Math.max(0, 58 - s.length))}`,
    "color:#e08a2e;font-weight:bold");

  const ator = (nome) => {
    if (!nome) return canvas.tokens.controlled[0]?.actor ?? game.user?.character ?? null;
    const tk = canvas.tokens.placeables.find((t) =>
      t.name.toLowerCase().includes(String(nome).toLowerCase()));
    return tk?.actor ?? null;
  };

  // --- 1. o módulo subiu inteiro -----------------------------------------
  T.versao = () => {
    titulo("1. o módulo subiu");
    const m = game.modules.get("trovador-assistant");
    ok("módulo ativo", !!m?.active);
    ok("versão 0.9.0", m?.version === "0.9.0", m?.version);
    ok("adaptador pf2e ativo", api()?.adapter?.constructor?.systemId === "pf2e" || !api()?.inert);
    ok("socketlib registrado", !!api()?.socket?.disponivel);
    ok("bloqueio de imunidade LIGADO",
      game.settings.get("trovador-assistant", "enforceCooldowns") === true);
    return !falhas;
  };

  // --- 2. os dados carregaram --------------------------------------------
  T.dados = () => {
    titulo("2. catálogo e cooldowns");
    const cat = api()?.catalog, cds = api()?.cooldowns;
    ok("16 ações no catálogo", cat?.ativas?.length === 16, `${cat?.ativas?.length}`);
    ok("11 definições de cooldown", cds?.ids?.length === 11, `${cds?.ids?.length}`);

    const orfaos = [];
    for (const a of cat.ativas) {
      for (const id of a.cooldowns ?? []) if (!cds.definicao(id)) orfaos.push(`${a.id}→${id}`);
    }
    ok("nenhum cooldown órfão", orfaos.length === 0, orfaos.join(", "));
    ok("Curar e Ferir sem imunidade (o motor não inventa)",
      (cat.obter("heal")?.cooldowns ?? []).length === 0 &&
      (cat.obter("harm")?.cooldowns ?? []).length === 0);
    ok("Escudo e Glass Shield têm recargas DIFERENTES",
      cat.obter("shield")?.reaction?.cooldown !== cat.obter("glass-shield")?.reaction?.cooldown);
    return true;
  };

  // --- 3. o defeito que invalidou os testes anteriores --------------------
  T.alvos = () => {
    titulo("3. dá para MARCAR alvo? (era o que quebrava tudo na 0.5.0)");
    const tk = canvas.tokens.placeables[0];
    const temNovo = typeof tk?.setTarget === "function";
    const temAntigo = typeof game.user.updateTokenTargets === "function";
    ok("token.setTarget existe (o caminho novo)", temNovo);
    console.log(`     game.user.updateTokenTargets: ${temAntigo ? "existe" : "NÃO existe — esperado no Foundry 14"}`);
    ok("há pelo menos um caminho de marcação", temNovo || temAntigo);
    return true;
  };

  // --- 4. void healing: o teste do dhampir, sem precisar de dhampir -------
  T.natureza = () => {
    titulo("4. quem é curado por Curar e quem é curado por Ferir");
    const ad = api()?.adapter;
    const linhas = canvas.tokens.placeables.filter((t) => t.actor).map((t) => ({
      token: t.name,
      "modo (trait)": t.actor.modeOfBeing ?? "?",
      "void healing": t.actor.system?.attributes?.hp?.negativeHealing === true ? "SIM" : "não",
      "Curar cura?": ad.isHealedBy(t.actor, "vitality") ? "cura" : "FERE",
      "Ferir cura?": ad.isHealedBy(t.actor, "void") ? "cura" : "FERE",
    }));
    console.table(linhas);

    const coerente = linhas.every((l) => (l["Curar cura?"] === "cura") !== (l["Ferir cura?"] === "cura"));
    ok("cada criatura é curada por exatamente uma das duas", coerente);
    const comVoid = linhas.filter((l) => l["void healing"] === "SIM");
    if (comVoid.length) {
      ok("quem tem void healing é FERIDO por Curar",
        comVoid.every((l) => l["Curar cura?"] === "FERE"));
      console.log(`     (${comVoid.map((l) => l.token).join(", ")} — é aqui que o painel tem de avisar)`);
    } else {
      console.log("%c     Nenhuma criatura com void healing nesta cena. Para ver o aviso do painel," +
                  "\n     ponha um morto-vivo ou um dhampir aliado na cena — é O teste desta versão.",
                  "color:#e08a2e");
    }
    return true;
  };

  // --- 5. a lista de ações é a do personagem? -----------------------------
  T.requisitos = (nome) => {
    titulo("5. o painel mostra só o que o personagem pode fazer");
    const a = ator(nome);
    if (!a) return ok("selecione um token primeiro", false);
    console.log(`     personagem: ${a.name}`);
    const linhas = api().catalog.paraAtor(a, api().adapter).map(({ spec, ok: pode, faltando }) => ({
      acao: spec.id,
      aparece: pode ? "SIM" : "não",
      falta: faltando.map((r) => game.i18n.localize(r.label)).join(" · ") || "—",
    }));
    console.table(linhas);
    const visiveis = linhas.filter((l) => l.aparece === "SIM").map((l) => l.acao);
    console.log(`     no painel: ${visiveis.join(", ") || "(nenhuma)"}`);
    ok("a lista não é o catálogo inteiro (o filtro está funcionando)",
      visiveis.length < linhas.length || linhas.length === 0);
    return true;
  };

  // --- 6. como cada ação vai ser resolvida --------------------------------
  T.probe = (nome) => {
    titulo("6. vias de resolução nesta instalação");
    const a = ator(nome);
    console.log(`     personagem: ${a?.name ?? "(nenhum)"} — a via "item" depende da ficha DELE`);
    return api().probe(a);
  };

  // --- 7. as três formas do Curar -----------------------------------------
  T.variantes = () => {
    titulo("7. Curar: as três formas");
    const base = api().catalog.obter("heal");
    if (!base) return ok("entrada 'heal' existe", false);
    const linhas = base.variants.map((v) => {
      const s = api().catalog.comVariante(base, v.id);
      return {
        variante: game.i18n.localize(v.label),
        alcance: s.targeting.rangeType,
        pés: s.targeting.rangeFeet ?? "—",
        "alvos": s.targeting.maxTargets?.all ? "todos na área" : (s.targeting.maxTargets?.base ?? 1),
        "exige disposto": s.targeting.requiresWilling ? "sim" : "não",
      };
    });
    console.table(linhas);
    ok("1 ação é toque", linhas[0].alcance === "touch");
    ok("2 ações são 30 pés", linhas[1].alcance === "ranged" && linhas[1]["pés"] === 30);
    ok("3 ações são emanação sem teto",
      linhas[2].alcance === "emanation" && linhas[2].alvos === "todos na área");
    return true;
  };

  // --- 8. imunidades em vigor ---------------------------------------------
  T.imunidades = (nome) => {
    titulo("8. imunidades agrupadas sobre um alvo");
    const alvo = ator(nome);
    if (!alvo) return ok("passe um nome de token", false);
    const ad = api().adapter, reg = api().cooldowns;
    const linhas = [];
    for (const id of reg.ids) {
      const def = reg.efetiva(id, { origem: alvo, alvo, adaptador: ad });
      for (const e of ad.cooldownEntries(alvo, def) ?? []) {
        linhas.push({
          imunidade: id, curandeiro: e.nome,
          falta: api().time.formatDuration(Math.max(0, e.endsAt - api().time.now())),
        });
      }
    }
    console.log(`     alvo: ${alvo.name}`);
    linhas.length ? console.table(linhas) : console.log("     nenhuma imunidade em vigor.");
    return linhas;
  };

  // --- 9. o autoteste do módulo (FASE 2: tempo, calendário, A17) ----------
  T.autoteste = () => {
    titulo("9. autoteste do módulo (tempo, settings do sistema, A17)");
    const texto = api().diagnoseText();
    console.log(texto);
    ok("o autoteste não reprovou", !/FALHA|❌/.test(texto),
       "abra Configurar → Trovador Assistant → Rodar autoteste");
    return texto;
  };

  // --- 10. a régua (FASE 3) ------------------------------------------------
  T.regua = (nome) => {
    titulo("10. régua — confira DUAS destas com a régua do Foundry");
    const origem = canvas.tokens.controlled[0]
      ?? canvas.tokens.placeables.find((t) => t.actor === ator(nome));
    if (!origem) return ok("selecione um token", false);
    const ad = api().adapter;
    const linhas = canvas.tokens.placeables
      .filter((t) => t !== origem && t.actor)
      .map((t) => ({
        de: origem.name, para: t.name,
        "módulo": ad.measureDistance(origem, t, {}),
        "sistema": typeof origem.distanceTo === "function" ? origem.distanceTo(t) : "?",
      }));
    console.table(linhas);
    const batem = linhas.every((l) => l.sistema === "?" || l["módulo"] === l.sistema);
    ok("o módulo mede igual ao sistema em todas as linhas", batem);
    console.log("%c     Isto compara o módulo com o helper do sistema. A régua VISUAL do Foundry" +
                "\n     é a terceira opinião: meça duas linhas à mão e confira.", "color:#e08a2e");
    return linhas;
  };

  // --- 11. BATERIA QUE ESCREVE — opcional, e avisa ------------------------
  /**
   * Cobre o que leitura nenhuma cobre: aplicar uma recarga, conferir que ela
   * bloqueia, adiantar o relógio e conferir que ela soltou. São os três casos
   * que sobraram dos roteiros antigos (Escudo, Rousing Splash, Bálsamo do
   * Oceano) e que só existem no tempo.
   *
   * ESCREVE em atores e ADIANTA O RELÓGIO. Use em cena de teste.
   */
  T.escrita = async (alvoNome) => {
    titulo("11. bateria que ESCREVE (recarga → bloqueio → tempo → soltou)");
    const eu = ator();
    const alvo = alvoNome ? ator(alvoNome) : eu;
    if (!eu || !alvo) return ok("selecione um token (e passe o nome de um alvo)", false);

    const ad = api().adapter, reg = api().cooldowns;
    const relogioAntes = api().time.now();
    console.log(`%c     ATENÇÃO: isto escreve em ${eu.name} e ${alvo.name} e adianta o relógio.` +
                `\n     Para desfazer o relógio no fim:  await game.time.advance(-1200)`, "color:#e08a2e;font-weight:bold");

    const consultar = (id, origem, destino) =>
      reg.consultar(id, { origem, alvo: destino, adaptador: ad });

    // (a) recarga do Escudo: bloqueia, e o tempo solta
    await reg.aplicar("shield-cooldown", { origem: eu, alvo: eu, adaptador: ad, inicioEm: api().time.now() });
    ok("Escudo: recarga aplicada bloqueia", consultar("shield-cooldown", eu, eu).ativo === true);
    await game.time.advance(600);
    ok("Escudo: 10 minutos depois, LIBEROU", consultar("shield-cooldown", eu, eu).ativo === false,
       "era o defeito da 0.5.0, corrigido na 0.6.0");

    // (b) os dois escudos são independentes
    await reg.aplicar("glass-shield-cooldown", { origem: eu, alvo: eu, adaptador: ad, inicioEm: api().time.now() });
    ok("Glass Shield em recarga NÃO bloqueia o Escudo comum",
       consultar("shield-cooldown", eu, eu).ativo === false &&
       consultar("glass-shield-cooldown", eu, eu).ativo === true);
    await reg.limpar("glass-shield-cooldown", { origem: eu, alvo: eu, adaptador: ad });

    // (c) imunidade global: qualquer um fica bloqueado
    await reg.aplicar("rousing-splash-immunity", { origem: eu, alvo, adaptador: ad, inicioEm: api().time.now() });
    ok("Rousing Splash: imunidade em vigor no alvo",
       consultar("rousing-splash-immunity", eu, alvo).ativo === true);
    const outro = canvas.tokens.placeables.map((t) => t.actor).find((a) => a && a !== eu && a !== alvo);
    if (outro) {
      ok("Rousing Splash: imunidade é GLOBAL (bloqueia outro conjurador também)",
         consultar("rousing-splash-immunity", outro, alvo).ativo === true);
    }
    await game.time.advance(600);
    ok("Rousing Splash: 10 minutos depois, LIBEROU",
       consultar("rousing-splash-immunity", eu, alvo).ativo === false);

    // (d) impulse do Kineticist pelo caminho de flags
    await reg.aplicar("oceans-balm-immunity", { origem: eu, alvo, adaptador: ad, inicioEm: api().time.now() });
    ok("Bálsamo do Oceano: imunidade em vigor (caminho de flags)",
       consultar("oceans-balm-immunity", eu, alvo).ativo === true);
    await reg.limpar("oceans-balm-immunity", { origem: eu, alvo, adaptador: ad });
    ok("Bálsamo do Oceano: removida", consultar("oceans-balm-immunity", eu, alvo).ativo === false);

    console.log(`     relógio: ${api().time.format(relogioAntes)} → ${api().time.format()}` +
                `  (adiantou ${Math.round((api().time.now() - relogioAntes) / 60)} min)`);
    return true;
  };

  // --- o que só olho e clique resolvem ------------------------------------
  T.manual = () => {
    console.log(`%c
╔══════════════════════════════════════════════════════════════════════╗
║  O QUE SÓ VOCÊ CONSEGUE TESTAR                                       ║
╚══════════════════════════════════════════════════════════════════════╝

1. ALVO MIRADO  (o defeito que invalidou os testes das versões anteriores)
   Abra o painel, escolha uma ação, escolha um alvo, clique em Resolver.
   O alvo tem de aparecer MIRADO na cena. Se não aparecer, pare aqui e me
   avise: sem isso, nada do resto vale.

2. IMUNIDADE SÓ NO RESULTADO
   Resolver Tratar Ferimentos e CANCELAR o diálogo → o painel avisa que não
   aplicou imunidade, e o paciente continua tratável.
   Resolver e ROLAR → a imunidade nasce, com o nome do curandeiro.

3. PAINEL VIVO
   Com o painel aberto: dê um item a alguém, ou remova uma imunidade.
   A tela muda sozinha, sem fechar e reabrir.

4. CURAR × FERIR  (o teste desta versão)
   Com um aliado de void healing na cena, escolher Curar: ele aparece
   marcado em vermelho, com o motivo. Trocar para Ferir: inverte.
   Trocar a variante 1/2/3 ações: o alcance muda, e a de 3 ações seleciona
   todo mundo de uma vez.

5. OS DOIS ESCUDOS
   Bloquear com Glass Shield NÃO pode impedir de lançar Escudo, e vice-versa.

6. APAGAR IMUNIDADE COM DOIS CURANDEIROS
   Dois curandeiros usam Medicina de Batalha no mesmo paciente → UM ícone só.
   Tentar apagar por qualquer caminho → abre o pop-up perguntando de qual.
   Confirmar sem marcar ninguém → não remove nada.

7. OS TRÊS CAMINHOS ATÉ O PAINEL
   a) botão à ESQUERDA do cabeçalho da ficha, com "Assistant" ao lado do ícone;
   b) botão no HUD do token (ao selecionar);
   c) botão do Mestre no menu de controles à esquerda → a lista tem de mostrar
      só tokens SEM dono de jogador, e o interruptor inclui os dos jogadores.

8. MEDICINA DE BATALHA PUXA O TRATAR FERIMENTOS
   Resolver Medicina de Batalha → o chat mostra o card da MEDICINA DE BATALHA
   e abre o diálogo do TRATAR FERIMENTOS. Os dois, nessa ordem.

9. ROUSING SPLASH: A MAGIA PASSA, OS PV NÃO
   Lançar duas vezes no mesmo alvo dentro de 10 minutos. O segundo lançamento
   ACONTECE (a magia não é recusada), mas os PV temporários são recusados.
   É de propósito: pela regra, a imunidade é aos PV, não à magia.

10. EXPIRAÇÃO DENTRO DE UM ENCONTRO
   Com um combate ABERTO, adiantar 1 hora no calendário → uma imunidade de
   1 hora tem de sumir. Sem a correção da FASE 2 ela ficaria: o Pathfinder não
   expira efeitos por tempo durante encontro. Repita com um token que NÃO
   está na iniciativa — foi o caso que te confundiu no teste passado.
`, "color:#b07de8");
  };

  T.tudo = async () => {
    falhas = 0;
    console.log("%c\nTrovador Assistant — teste consolidado 0.9.0", "font-size:15px;font-weight:bold;color:#b07de8");
    T.versao(); T.dados(); T.alvos(); T.natureza();
    T.requisitos(); T.probe(); T.variantes(); T.autoteste(); T.regua();
    titulo(falhas ? `${falhas} FALHA(S) — me mande o console inteiro` : "tudo certo na parte automática");
    console.log("%cFalta a bateria que ESCREVE (recarga, tempo, imunidade global):" +
                "\n    await TA.escrita(\"Nome do alvo\")" +
                "\nEla adianta o relógio em 20 minutos. Use em cena de teste.",
                "color:#e08a2e;font-weight:bold");
    T.manual();
    return { falhas };
  };

  globalThis.TA = T;
  console.log("%c[TA] pronto. Selecione o curandeiro e rode:  await TA.tudo()",
              "color:#b07de8;font-size:14px;font-weight:bold");
})();
