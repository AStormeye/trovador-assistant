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

7. BOTÃO NA FICHA
   À esquerda do cabeçalho, com o nome "Assistant" ao lado do ícone.
`, "color:#b07de8");
  };

  T.tudo = async () => {
    falhas = 0;
    console.log("%c\nTrovador Assistant — teste consolidado 0.9.0", "font-size:15px;font-weight:bold;color:#b07de8");
    T.versao(); T.dados(); T.alvos(); T.natureza();
    T.requisitos(); T.probe(); T.variantes();
    titulo(falhas ? `${falhas} FALHA(S) — me mande o console inteiro` : "tudo certo na parte automática");
    T.manual();
    return { falhas };
  };

  globalThis.TA = T;
  console.log("%c[TA] pronto. Selecione o curandeiro e rode:  await TA.tudo()",
              "color:#b07de8;font-size:14px;font-weight:bold");
})();
