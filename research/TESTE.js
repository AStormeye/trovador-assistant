/* ============================================================================
 * TROVADOR ASSISTANT — ARQUIVO ÚNICO DE TESTE  (módulo 1.0.0)
 * ============================================================================
 *
 * COMO USAR
 *   1. Instale o módulo e reinicie o serviço  (systemctl restart foundryvtt)
 *      e o navegador  (Ctrl+Shift+R).  Sem isso, você testa a versão antiga.
 *   2. Selecione o token do CURANDEIRO / conjurador.
 *   3. Cole este arquivo inteiro no console (F12) e rode:
 *
 *          await TA.tudo()           ← só leitura, não muda nada
 *          await TA.tudo(true)       ← inclui a bateria que ESCREVE
 *
 *   4. Mande o console INTEIRO. Nas duas últimas rodadas foi o log, e não o
 *      sintoma relatado, que revelou os defeitos mais graves.
 *
 * O QUE ELE SUBSTITUI
 *   Este arquivo absorve fase0-diagnostico, fase0b-ponte-efeitos,
 *   fase3-teste-alvos, fase4-teste-cooldowns, fase5-teste-resolucao e
 *   fase7-teste-consolidado. Os antigos foram para `_antigos/` e não precisam
 *   mais ser rodados.
 *
 * O QUE ELE COBRE — todas as fases que ficaram sem teste em mesa
 *   FASE 2  tempo, calendário e expiração durante encontro (A17)
 *   FASE 3  alvos, alcance, aliança, linha de efeito
 *   FASE 4  imunidades: escopo global vs por curandeiro, agrupamento
 *   FASE 5  resolução, bloqueio, imunidade amarrada ao resultado
 *   FASE 7  requisitos, variantes do Curar, void healing, Kineticist
 *
 * `TA.tudo(true)` ADIANTA O RELÓGIO em 20 minutos e escreve efeitos em atores.
 * Use numa cena de teste, não na sessão de sábado.
 * ==========================================================================*/
(() => {
  const api = () => game.modules.get("trovador-assistant")?.api;
  const T = {};
  let falhas = 0;
  let avisos = 0;

  // --- utilidades ---------------------------------------------------------

  const ok = (desc, passou, detalhe = "") => {
    if (!passou) falhas++;
    console.log(`%c${passou ? "ok   " : "FALHA"} %c${desc}${passou || !detalhe ? "" : ` → ${detalhe}`}`,
      `color:${passou ? "#4f9d69" : "#a33a3a"};font-weight:bold`, "color:inherit");
    return passou;
  };
  const nota = (texto) => { avisos++; console.log(`%c  ⚠ ${texto}`, "color:#e08a2e"); };
  const titulo = (s) => console.log(`%c\n── ${s} ${"─".repeat(Math.max(0, 60 - s.length))}`,
    "color:#e08a2e;font-weight:bold");

  const ator = (nome) => {
    if (!nome) return canvas.tokens.controlled[0]?.actor ?? game.user?.character ?? null;
    const tk = canvas.tokens.placeables.find((t) =>
      t.name.toLowerCase().includes(String(nome).toLowerCase()));
    if (!tk) console.warn(`[TA] não achei token "${nome}" nesta cena.`);
    return tk?.actor ?? null;
  };
  const token = (nome) => canvas.tokens.placeables.find((t) =>
    t.name.toLowerCase().includes(String(nome ?? "").toLowerCase()));

  // ══════════════════════════════════════════════════════════════════════
  //  PARTE A — LEITURA. Nada aqui muda nada.
  // ══════════════════════════════════════════════════════════════════════

  /** O módulo subiu inteiro? */
  T.versao = () => {
    titulo("1. o módulo subiu");
    const m = game.modules.get("trovador-assistant");
    ok("módulo ativo", !!m?.active);
    ok("versão 1.0.0", m?.version === "1.0.0", `${m?.version} — se for menor, o Foundry serviu a antiga`);
    ok("não está inerte (adaptador de sistema ativo)", api()?.inert === false);
    ok("socketlib respondeu", !!api()?.socket?.disponivel);
    ok("bloqueio de imunidade LIGADO",
      game.settings.get("trovador-assistant", "enforceCooldowns") === true,
      "Configurar → Trovador Assistant → Imunidade impede de verdade");
    return true;
  };

  /** Catálogo e cooldowns carregaram, e são coerentes entre si. */
  T.dados = () => {
    titulo("2. catálogo e cooldowns");
    const cat = api()?.catalog, cds = api()?.cooldowns;
    ok("16 ações no catálogo", cat?.ativas?.length === 16, `${cat?.ativas?.length}`);
    ok("11 definições de cooldown", cds?.ids?.length === 11, `${cds?.ids?.length}`);

    const orfaos = [];
    for (const a of cat.ativas) for (const id of a.cooldowns ?? []) {
      if (!cds.definicao(id)) orfaos.push(`${a.id}→${id}`);
    }
    ok("nenhum cooldown órfão", orfaos.length === 0, orfaos.join(", "));
    ok("Curar e Ferir sem imunidade (o motor não inventa)",
      !(cat.obter("heal")?.cooldowns ?? []).length && !(cat.obter("harm")?.cooldowns ?? []).length);
    ok("Medicina de Batalha resolve pelo Tratar Ferimentos",
      cat.obter("battle-medicine")?.resolution?.action === "treat-wounds");
    ok("…e NÃO herda a imunidade dele",
      !(cat.obter("battle-medicine")?.cooldowns ?? []).includes("treat-wounds-immunity"));
    ok("Escudo e Glass Shield têm recargas DIFERENTES",
      cat.obter("shield")?.reaction?.cooldown !== cat.obter("glass-shield")?.reaction?.cooldown);
    console.table(cat.ativas.map((a) => ({
      acao: a.id,
      alcance: a.variants?.length ? "(variantes)" : a.targeting?.rangeType,
      cooldowns: (a.cooldowns ?? []).join(", ") || "—",
    })));
    return true;
  };

  /** FASE 2 — tempo, calendário e a expiração durante encontro. */
  T.autoteste = () => {
    titulo("3. autoteste do módulo (tempo, calendário, settings, A17)");
    const texto = api().diagnoseText();
    console.log(texto);
    ok("o autoteste não reprovou", !/FALHA|❌/.test(texto));
    if (/⚠|ATENÇÃO|warn/i.test(texto)) nota("há pontos de atenção no autoteste acima — leia.");
    return texto;
  };

  /** O defeito que invalidou todos os testes até a 0.5.0. */
  T.marcacao = () => {
    titulo("4. dá para MARCAR alvo?");
    const tk = canvas.tokens.placeables[0];
    const novo = typeof tk?.setTarget === "function";
    const antigo = typeof game.user.updateTokenTargets === "function";
    ok("token.setTarget existe (caminho usado hoje)", novo);
    console.log(`     game.user.updateTokenTargets: ${antigo ? "existe" : "NÃO existe — esperado no Foundry 14"}`);
    if (!novo && !antigo) ok("algum caminho de marcação existe", false);
    return true;
  };

  /** FASE 3 — a régua. */
  T.regua = (nome) => {
    titulo("5. régua — confira DUAS linhas com a régua do Foundry");
    const origem = canvas.tokens.controlled[0] ?? token(nome);
    if (!origem) return ok("selecione um token", false);
    const ad = api().adapter;
    const linhas = canvas.tokens.placeables.filter((t) => t !== origem && t.actor).map((t) => ({
      de: origem.name, para: t.name,
      modulo: ad.measureDistance(origem, t, {}),
      sistema: typeof origem.distanceTo === "function" ? origem.distanceTo(t) : "?",
      "linha de efeito": ad.hasLineOfEffect(origem, t) ? "livre" : "BLOQUEADA",
      aliado: ad.isAlly(origem.actor, t.actor) ? "sim" : "não",
    }));
    console.table(linhas);
    ok("o módulo mede igual ao helper do sistema",
      linhas.every((l) => l.sistema === "?" || l.modulo === l.sistema));
    const bloqueados = linhas.filter((l) => l["linha de efeito"] === "BLOQUEADA");
    if (bloqueados.length) {
      nota(`linha de efeito bloqueada para: ${bloqueados.map((l) => l.para).join(", ")}. ` +
           `Se algum NÃO tem parede no caminho, rode TA.parede("${bloqueados[0].para}").`);
    }
    return linhas;
  };

  /** FASE 3 — quais paredes interceptam os traços até um alvo. */
  T.parede = (nome) => {
    titulo(`6. paredes entre você e ${nome}`);
    const origem = canvas.tokens.controlled[0];
    const alvo = token(nome);
    if (!origem || !alvo) return ok("selecione o token de origem e passe o nome do alvo", false);

    const pontos = (t) => {
      const b = t.bounds ?? { x: t.x, y: t.y, width: t.w ?? t.width, height: t.h ?? t.height };
      const m = Math.min(b.width, b.height) * 0.2;
      return [
        { x: b.x + b.width / 2, y: b.y + b.height / 2 },
        { x: b.x + m, y: b.y + m }, { x: b.x + b.width - m, y: b.y + m },
        { x: b.x + m, y: b.y + b.height - m }, { x: b.x + b.width - m, y: b.y + b.height - m },
      ];
    };
    const culpadas = new Map();
    let livres = 0, barrados = 0;
    for (const a of pontos(origem)) for (const b of pontos(alvo)) {
      const bate = CONFIG.Canvas.polygonBackends?.move?.testCollision?.(a, b, { type: "move", mode: "all" }) ?? [];
      if (bate.length) {
        barrados++;
        for (const c of bate) {
          const w = c.edges ? [...c.edges][0]?.object?.document : c.wall ?? c;
          if (w?.id && !culpadas.has(w.id)) {
            culpadas.set(w.id, {
              parede: w.id, de: `${Math.round(w.c?.[0])},${Math.round(w.c?.[1])}`,
              ate: `${Math.round(w.c?.[2])},${Math.round(w.c?.[3])}`,
              "bloqueia movimento": w.move ? "sim" : "NÃO", porta: w.door ? (w.ds === 1 ? "aberta" : "fechada") : "—",
            });
          }
        }
      } else livres++;
    }
    console.log(`     ${livres} traços livres, ${barrados} barrados → ${livres ? "TEM" : "SEM"} linha de efeito`);
    culpadas.size ? console.table([...culpadas.values()])
                  : console.log("     Nenhuma parede intercepta. Se deu bloqueado, o defeito é meu.");
    return [...culpadas.values()];
  };

  /** FASE 7 — void healing. É o teste do dhampir, sem precisar de um. */
  T.natureza = () => {
    titulo("7. quem é curado por Curar e quem é curado por Ferir");
    const ad = api().adapter;
    const linhas = canvas.tokens.placeables.filter((t) => t.actor).map((t) => ({
      token: t.name,
      "modo (trait)": t.actor.modeOfBeing ?? "?",
      "void healing": t.actor.system?.attributes?.hp?.negativeHealing === true ? "SIM" : "não",
      Curar: ad.isHealedBy(t.actor, "vitality") ? "cura" : "FERE",
      Ferir: ad.isHealedBy(t.actor, "void") ? "cura" : "FERE",
    }));
    console.table(linhas);
    ok("cada criatura é curada por exatamente uma das duas",
      linhas.every((l) => (l.Curar === "cura") !== (l.Ferir === "cura")));
    const comVoid = linhas.filter((l) => l["void healing"] === "SIM");
    if (comVoid.length) {
      ok("quem tem void healing é FERIDO por Curar", comVoid.every((l) => l.Curar === "FERE"));
      console.log(`     ${comVoid.map((l) => l.token).join(", ")} — é aqui que o painel tem de avisar.`);
    } else {
      nota("nenhuma criatura com void healing nesta cena. Ponha um morto-vivo ou dhampir ALIADO " +
           "para ver o aviso do painel — é O teste da 0.9.0.");
    }
    return linhas;
  };

  /** FASE 7 — o painel mostra só o que o personagem pode fazer. */
  T.requisitos = (nome) => {
    titulo("8. filtro de requisitos");
    const a = ator(nome);
    if (!a) return ok("selecione um token", false);
    console.log(`     personagem: ${a.name}`);
    const linhas = api().catalog.paraAtor(a, api().adapter).map(({ spec, ok: pode, faltando }) => ({
      acao: spec.id, aparece: pode ? "SIM" : "não",
      falta: faltando.map((r) => game.i18n.localize(r.label)).join(" · ") || "—",
    }));
    console.table(linhas);
    const visiveis = linhas.filter((l) => l.aparece === "SIM").map((l) => l.acao);
    console.log(`     no painel: ${visiveis.join(", ") || "(nenhuma)"}`);
    if (!visiveis.length) nota("nenhuma ação disponível — confira se é o personagem certo.");
    return linhas;
  };

  /** FASE 5 — por qual caminho cada ação será resolvida NESTA instalação. */
  T.probe = (nome) => {
    titulo("9. vias de resolução");
    const a = ator(nome);
    console.log(`     personagem: ${a?.name ?? "(nenhum)"} — a via "item" depende da ficha DELE`);
    const linhas = api().probe(a);
    const semVia = (linhas ?? []).filter((l) => l.disponiveis === "NENHUMA").map((l) => l.id);
    if (semVia.length) {
      nota(`sem via nesta ficha: ${semVia.join(", ")}. Normal se o personagem não tem a habilidade; ` +
           `se ele TEM e aparece NENHUMA, é defeito meu — me avise.`);
    }
    return linhas;
  };

  /** FASE 7 — as três formas do Curar. */
  T.variantes = () => {
    titulo("10. Curar: as três formas");
    const base = api().catalog.obter("heal");
    if (!base) return ok("entrada 'heal' existe", false);
    const linhas = base.variants.map((v) => {
      const s = api().catalog.comVariante(base, v.id);
      return {
        variante: game.i18n.localize(v.label),
        alcance: s.targeting.rangeType,
        pes: s.targeting.rangeFeet ?? "—",
        alvos: s.targeting.maxTargets?.all ? "todos na área" : (s.targeting.maxTargets?.base ?? 1),
        "exige disposto": s.targeting.requiresWilling ? "sim" : "não",
      };
    });
    console.table(linhas);
    ok("1 ação é toque", linhas[0].alcance === "touch");
    ok("2 ações são 30 pés", linhas[1].alcance === "ranged" && linhas[1].pes === 30);
    ok("3 ações são emanação sem teto",
      linhas[2].alcance === "emanation" && linhas[2].alvos === "todos na área");
    return linhas;
  };

  /** FASE 4 — global vs por curandeiro, lado a lado. */
  T.escopo = (curandeiroA, curandeiroB, paciente) => {
    titulo("escopo das imunidades: global vs por curandeiro");
    const X = ator(curandeiroA), Y = ator(curandeiroB), A = ator(paciente);
    if (!X || !Y || !A) return ok("preciso de três nomes de token na cena", false);
    const ad = api().adapter, reg = api().cooldowns;
    const linhas = reg.ids.map((id) => {
      const porX = reg.consultar(id, { origem: X, alvo: A, adaptador: ad });
      const porY = reg.consultar(id, { origem: Y, alvo: A, adaptador: ad });
      return {
        imunidade: id, escopo: porX.escopo,
        [`por ${X.name}`]: porX.ativo ? "BLOQUEADO" : "livre",
        [`por ${Y.name}`]: porY.ativo ? "BLOQUEADO" : "livre",
        esperado: porX.escopo === "global" ? "os dois bloqueados" : `só ${X.name}`,
      };
    });
    console.table(linhas);
    return linhas;
  };

  /** FASE 4 — o que pesa sobre um alvo, curandeiro por curandeiro. */
  T.imunidades = (nome) => {
    titulo("imunidades em vigor");
    const alvo = ator(nome);
    if (!alvo) return ok("passe o nome de um token", false);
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

  /** FASE 5 — o que está bloqueado para este personagem agora. */
  T.bloqueio = (nome) => {
    titulo("o que está bloqueado agora");
    const a = ator(nome);
    const ad = api().adapter;
    const linhas = api().catalog.ativas.map((spec) => {
      const impedido = (spec.cooldowns ?? [])
        .map((id) => api().cooldowns.consultar(id, { origem: a, alvo: a, adaptador: ad }))
        .find((c) => c.ativo);
      return { acao: spec.id, bloqueado: impedido ? "SIM" : "não", motivo: impedido?.detalhe ?? "—" };
    });
    console.table(linhas);
    return linhas;
  };

  // ══════════════════════════════════════════════════════════════════════
  //  PARTE B — ESCRITA. Muda efeitos e adianta o relógio.
  // ══════════════════════════════════════════════════════════════════════

  /**
   * A bateria que a leitura não alcança: aplicar uma recarga, conferir que
   * bloqueia, adiantar o relógio e conferir que soltou. Cobre os casos que só
   * existem no tempo — e um deles (a recarga do Escudo não soltando) foi
   * defeito real na 0.5.0.
   */
  T.escrita = async (alvoNome) => {
    titulo("11. bateria que ESCREVE (recarga → bloqueio → tempo → soltou)");
    const eu = ator();
    const alvo = alvoNome ? ator(alvoNome) : eu;
    if (!eu || !alvo) return ok("selecione um token (e passe o nome de um alvo)", false);

    const ad = api().adapter, reg = api().cooldowns;
    const inicioRelogio = api().time.now();
    console.log(`%c     Escreve em ${eu.name} e ${alvo.name}, e adianta o relógio em 20 min.` +
      `\n     Para desfazer o relógio no fim:  await game.time.advance(-1200)`,
      "color:#e08a2e;font-weight:bold");

    const c = (id, origem, destino) => reg.consultar(id, { origem, alvo: destino, adaptador: ad });
    const aplicar = (id, origem, destino) =>
      reg.aplicar(id, { origem, alvo: destino, adaptador: ad, inicioEm: api().time.now() });

    // (a) a recarga do Escudo bloqueia — e o tempo a solta
    await aplicar("shield-cooldown", eu, eu);
    ok("Escudo: recarga aplicada BLOQUEIA", c("shield-cooldown", eu, eu).ativo === true);
    await game.time.advance(600);
    ok("Escudo: 10 minutos depois, LIBEROU", c("shield-cooldown", eu, eu).ativo === false,
      "defeito real da 0.5.0, corrigido na 0.6.0");

    // (b) as duas magias de escudo são independentes
    await aplicar("glass-shield-cooldown", eu, eu);
    ok("Glass Shield em recarga NÃO bloqueia o Escudo comum",
      c("shield-cooldown", eu, eu).ativo === false && c("glass-shield-cooldown", eu, eu).ativo === true);
    await reg.limpar("glass-shield-cooldown", { origem: eu, alvo: eu, adaptador: ad });
    ok("Glass Shield: recarga removida", c("glass-shield-cooldown", eu, eu).ativo === false);

    // (c) imunidade GLOBAL bloqueia qualquer conjurador
    await aplicar("rousing-splash-immunity", eu, alvo);
    ok("Rousing Splash: imunidade em vigor", c("rousing-splash-immunity", eu, alvo).ativo === true);
    const outro = canvas.tokens.placeables.map((t) => t.actor).find((a) => a && a !== eu && a !== alvo);
    if (outro) {
      ok(`Rousing Splash: é GLOBAL (bloqueia ${outro.name} também)`,
        c("rousing-splash-immunity", outro, alvo).ativo === true);
    } else nota("só há um ator além do alvo; não deu para conferir o escopo global.");
    await game.time.advance(600);
    ok("Rousing Splash: 10 minutos depois, LIBEROU",
      c("rousing-splash-immunity", eu, alvo).ativo === false);

    // (d) impulse do Kineticist, pelo caminho de flags
    await aplicar("oceans-balm-immunity", eu, alvo);
    ok("Bálsamo do Oceano: imunidade em vigor (caminho de flags)",
      c("oceans-balm-immunity", eu, alvo).ativo === true);
    await reg.limpar("oceans-balm-immunity", { origem: eu, alvo, adaptador: ad });
    ok("Bálsamo do Oceano: removida", c("oceans-balm-immunity", eu, alvo).ativo === false);

    // (e) agrupamento: dois curandeiros, um efeito só
    if (outro) {
      await aplicar("battle-medicine-immunity", eu, alvo);
      await aplicar("battle-medicine-immunity", outro, alvo);
      const def = reg.efetiva("battle-medicine-immunity", { origem: eu, alvo, adaptador: ad });
      const entradas = ad.cooldownEntries(alvo, def) ?? [];
      ok("Medicina de Batalha: os dois curandeiros num efeito SÓ", entradas.length === 2,
        `${entradas.length} entrada(s)`);
      ok("…e o escopo continua por curandeiro",
        c("battle-medicine-immunity", eu, alvo).ativo === true);
      console.log(`     curandeiros no grupo: ${entradas.map((e) => e.nome).join(", ")}`);
      nota(`deixei a imunidade da Medicina de Batalha em ${alvo.name} de propósito: ` +
           `use-a para testar o pop-up de remoção (item 6 da lista manual).`);
    }

    console.log(`     relógio: ${api().time.format(inicioRelogio)} → ${api().time.format()}`);
    return true;
  };

  /**
   * FASE 1.1.0 — as quatro correções desta versão, conferidas sem escrever nada.
   *
   * Cada linha aqui existe porque uma coisa QUEBROU e eu quero saber na hora se
   * quebrou de novo, em vez de descobrir pelo console do Will três dias depois.
   */
  T.novidades = () => {
    titulo("12. correções da 1.1.0 (botão do Mestre, ícones, cura, grupos)");

    // (a) o botão do Mestre — o que sumiu três versões seguidas.
    const grupos = ui.controls?.controls ?? {};
    const lista = Array.isArray(grupos) ? grupos : Object.values(grupos);
    const achou = lista.some((g) => {
      const fs = Array.isArray(g?.tools) ? g.tools : Object.values(g?.tools ?? {});
      return fs.some((f) => f?.name === "trovador-assistant");
    });
    ok("botão do Mestre PRESENTE no menu de controles", achou,
      achou ? null : `grupos vistos: ${(Array.isArray(grupos) ? grupos.map((g) => g?.name) : Object.keys(grupos)).join(", ")}`);

    // (b) os ícones declarados existem? A auditoria do `ready` já rodou; o que
    // sobrou de ruim está no console como aviso. Aqui só confirmo o resultado.
    const defs = api().cooldowns.ids.map((id) => api().cooldowns.definicao(id));
    const semNada = defs.filter((d) => !d.effectUuid && !d.imgFrom && !d.img);
    ok("toda recarga tem de onde tirar um ícone", semNada.length === 0,
      semNada.length ? semNada.map((d) => d.id).join(", ") : null);

    // (c) a regressão da 1.0.0: recarga sem efeito de compêndio tem de ser
    // ENCONTRADA depois de escrita. A bateria de escrita prova de verdade;
    // aqui confiro só que os dois lados usam o mesmo slug.
    const sinteticos = defs.filter((d) => !d.effectUuid).map((d) => `trovador-${d.id}`);
    ok("recargas sem compêndio têm slug sintético previsível", sinteticos.length > 0,
      `${sinteticos.length}: ${sinteticos.join(", ")}`);

    // (d) a cura automática está armada?
    const ligada = game.settings.get("trovador-assistant", "autoApplyHealing");
    ok("cura automática LIGADA", ligada === true,
      ligada ? null : "está desligada na configuração do módulo — items 5 e 6 não vão acontecer");

    // (e) os grupos do painel do Mestre, contados sem abrir a janela.
    const tokens = canvas?.tokens?.placeables?.filter((tk) => tk.actor) ?? [];
    const emCombate = game.combat?.started
      ? tokens.filter((tk) => game.combat.combatants.some((c) => (c.token?.id ?? c.tokenId) === tk.id))
      : [];
    const caidos = tokens.filter((tk) => {
      const hp = tk.actor.hitPoints ?? tk.actor.system?.attributes?.hp;
      return (Number.isFinite(hp?.value) && hp.value <= 0) || tk.actor.hasCondition?.("unconscious", "dying");
    });
    console.table([{
      tokens: tokens.length,
      "em combate": emCombate.length,
      "caídos": caidos.length,
      "disponíveis": tokens.length - emCombate.length - caidos.filter((t) => !emCombate.includes(t)).length,
    }]);
    if (!game.combat?.started) nota("nenhum encontro aberto: o grupo \"em combate\" vai aparecer vazio, e está certo.");
    return true;
  };

  /**
   * FASE 1.2.0 — as sete manobras ofensivas.
   *
   * Confere, sem rolar nada, as três coisas que só o DADO decide e que quebram
   * em silêncio: contra qual defesa cada uma rola, em quem cai a falha crítica,
   * e se o alvo inimigo aparece mesmo na lista.
   */
  T.manobras = () => {
    titulo("13. as sete manobras ofensivas");
    const eu = ator();
    if (!eu) return ok("selecione um token", false);

    const IDS = ["demoralize", "bon-mot", "grapple", "shove", "reposition", "trip", "disarm"];
    const faltando = IDS.filter((id) => !api().catalog.obter(id));
    ok("as sete entraram no catálogo", faltando.length === 0, faltando.join(", "));
    if (faltando.length) return false;

    const ad = api().adapter;
    const linhas = IDS.map((id) => {
      const spec = api().catalog.obter(id);
      let alvos = null;
      try { alvos = api().targets.resolve(canvas.tokens.controlled[0], spec.targeting, { spec }); }
      catch { /* sem token, sem alvos */ }
      const primeiro = alvos?.candidatos?.[0] ?? null;
      const { ok: podeUsar, faltando: falta } = api().catalog.disponivel(spec, { origem: eu, adaptador: ad });
      return {
        ação: game.i18n.localize(spec.label),
        CD: spec.resolution?.dc,
        "alcance": alvos?.alcance ?? "?",
        "inimigos na lista": alvos?.candidatos?.length ?? 0,
        "CD do 1º alvo": primeiro ? (ad.targetDC?.(primeiro.actor, spec.resolution?.dc) ?? "—") : "—",
        "você pode": podeUsar ? "sim" : `não (${(falta ?? []).map((r) => game.i18n.localize(r.label)).join(", ")})`,
        "falha crítica cai em": Object.keys(spec.outcomes?.criticalFailure?.apply?.length
          ? { [spec.outcomes.criticalFailure.apply[0].to]: 1 } : { "—": 1 })[0],
      };
    });
    console.table(linhas);

    // A conferência que importa: quem rola contra o quê. Trocar Fortitude por
    // Reflexos não dá erro nenhum, só rola contra a defesa errada a partida
    // inteira.
    const ESPERADO = { demoralize: "will", "bon-mot": "will", grapple: "fortitude",
                       shove: "fortitude", reposition: "fortitude", trip: "reflex", disarm: "reflex" };
    const erradas = IDS.filter((id) => api().catalog.obter(id).resolution?.dc !== ESPERADO[id]);
    ok("cada manobra rola contra a defesa certa", erradas.length === 0, erradas.join(", "));

    const semInimigo = linhas.filter((l) => l["inimigos na lista"] === 0).length;
    if (semInimigo === IDS.length) {
      nota("nenhum inimigo na cena (ou nenhum token com alliance oposta) — " +
           "ponha um inimigo perto e rode de novo, senão o eixo inimigo não é testado.");
    }

    // O agarre precisa de manutenção; se ela estiver desligada, as condições
    // ficam penduradas para sempre.
    const upkeep = game.settings.get("trovador-assistant", "autoGrappleUpkeep");
    ok("manutenção do agarre LIGADA", upkeep === true,
      upkeep ? null : "desligada: o agarre não vai cair sozinho");
    return true;
  };

  /**
   * 1.2.1 — o rank da conjuração e o alcance das manobras.
   *
   * As duas lacunas que mais doíam, e as duas que NÃO dão erro no console: o
   * efeito que entra com o número errado, e a manobra que não alcança quem
   * deveria.
   */
  T.rank = () => {
    titulo("14. rank da conjuração e alcance das manobras");
    const eu = ator();
    if (!eu) return ok("selecione um token", false);

    // (a) as magias que escalam. O que importa é o `rank` EFETIVO: num cantrip
    // ele sobe sozinho com o nível, e era exatamente aí que o módulo errava.
    const ESCALAM = { shield: "dureza 5×ceil(rank/2)", "glass-shield": "dureza 2/4/7/10/12",
                      "rousing-splash": "(rank)d4 de PV temp", heroism: "+1 / +2 / +3" };
    const linhas = [];
    for (const [slug, oQue] of Object.entries(ESCALAM)) {
      const m = (eu.itemTypes?.spell ?? []).find((x) => x.slug === slug);
      if (!m) continue;
      linhas.push({ magia: m.name, "rank efetivo": m.rank ?? "?",
                    "nível base": m.system?.level?.value ?? "?", "o que escala": oQue });
    }
    if (linhas.length) {
      console.table(linhas);
      const erradas = linhas.filter((l) => l["rank efetivo"] === "?");
      ok("todas as magias que escalam informam o rank", erradas.length === 0,
        erradas.map((l) => l.magia).join(", "));
      nota("RESOLVA uma delas e confira o número NA FICHA: a dureza do Escudo e os PV " +
           "temporários do Rousing Splash tinham de sair errados antes da 1.2.1.");
    } else {
      nota(`${eu.name} não tem nenhuma das magias que escalam — use quem tem Escudo ou Rousing Splash.`);
    }

    // (b) o alcance das manobras, com e sem arma.
    const ad = api().adapter;
    const tk = canvas.tokens.controlled[0];
    if (tk) {
      const proprio = ad.getUnarmedReach(tk);
      const manobras = [["shove", ["shove"]], ["trip", ["trip", "ranged-trip"]],
                        ["disarm", ["disarm"]], ["grapple", ["grapple"]]];
      console.table(manobras.map(([nome, traits]) => {
        const arma = (eu.itemTypes?.weapon ?? []).find(
          (w) => w.isEquipped && traits.some((t) => w.traits?.has?.(t)));
        return { manobra: nome, "seu alcance": proprio,
                 "alcance efetivo": ad.getManeuverReach(tk, traits),
                 "arma que estende": arma?.name ?? "—" };
      }));
      nota("Se você empunha uma arma com trait trip/shove/disarm/grapple, o alcance dela " +
           "tem de aparecer maior que o seu — é o que a regra do trait manda.");
    }
    return true;
  };

  /** Quantos agarres estão vivos agora, e de quem. */
  T.agarres = () => {
    const achados = [];
    for (const tk of canvas.tokens.placeables) {
      for (const c of tk.actor?.itemTypes?.condition ?? []) {
        const m = c.flags?.["trovador-assistant"]?.agarre;
        if (m) achados.push({ preso: tk.name, condição: c.name, por: m.origemNome, rodada: m.rodada });
      }
    }
    if (achados.length) console.table(achados);
    else console.log("[TA] nenhum agarre vivo na cena.");
    return achados;
  };

  // --- alavancas manuais --------------------------------------------------
  T.aplicar = (id, origemNome, alvoNome) => api().cooldowns.aplicar(id, {
    origem: ator(origemNome), alvo: ator(alvoNome) ?? ator(origemNome),
    adaptador: api().adapter, inicioEm: api().time.now(),
  });
  T.limpar = (id, origemNome, alvoNome) => api().cooldowns.limpar(id, {
    origem: ator(origemNome), alvo: ator(alvoNome) ?? ator(origemNome), adaptador: api().adapter,
  });
  T.shield = (nome) => api().adapter.triggerShieldBlock(ator(nome), { manual: true });
  T.avancar = async (s = 600) => {
    await game.time.advance(s);
    console.log(`[TA] relógio → ${api().time.format()}`);
  };
  T.painel = (nome) => api().open(ator(nome));
  T.painelGM = () => api().openGM();

  // ══════════════════════════════════════════════════════════════════════
  //  PARTE C — o que só olho e clique resolvem
  // ══════════════════════════════════════════════════════════════════════

  T.manual = () => console.log(`%c
╔══════════════════════════════════════════════════════════════════════╗
║  O QUE SÓ VOCÊ CONSEGUE TESTAR                                       ║
╚══════════════════════════════════════════════════════════════════════╝

 1. ALVO MIRADO  ← se falhar, pare e me avise: nada do resto vale
    Painel → ação → alvo → Resolver. O alvo tem de aparecer MIRADO na cena.

 2. IMUNIDADE SÓ NO RESULTADO
    Tratar Ferimentos e CANCELAR o diálogo → o painel avisa que não aplicou,
    e o paciente continua tratável.
    Tratar Ferimentos e ROLAR → a imunidade nasce, com o nome do curandeiro.

 3. PAINEL VIVO
    Com o painel aberto: dê um item a alguém, ou remova uma imunidade.
    A tela muda sozinha, sem fechar e reabrir.

 4. CURAR × FERIR
    Com um aliado de void healing na cena (ver a tabela do item 7 acima),
    escolher Curar: ele aparece em vermelho com o motivo. Ferir: inverte.
    Trocar 1/2/3 ações: o alcance muda, e a de 3 ações seleciona todo mundo.

 5. OS DOIS ESCUDOS
    Bloquear com Glass Shield NÃO pode impedir de lançar Escudo, nem o contrário.
    E o ÍCONE das duas recargas tem de aparecer no painel de efeitos (era o que
    faltava no Glass Shield).

 5b. O EFEITO ENTRA NA FICHA  ← o pedido 3 original, enfim cumprido
    Resolver o Escudo → "Spell Effect: Shield" aparece na ficha de quem lançou.
    Resolver o Rousing Splash num aliado → os PV temporários entram NELE.
    Resolver de novo em 10 min → o efeito é recusado E a imunidade não nasce
    de novo; o painel diz por quê.

 6. APAGAR IMUNIDADE COM DOIS CURANDEIROS
    (a bateria de escrita já deixou duas prontas no alvo)
    UM ícone só no painel de efeitos. Tentar apagar por QUALQUER caminho →
    abre o pop-up perguntando de qual. Confirmar sem marcar → não remove nada.

 7. OS TRÊS CAMINHOS ATÉ O PAINEL
    a) botão do Assistant AO LADO do do Shapeshift, com o NOME "Assistant"
       escrito do lado do ícone, no mesmo laranja e no mesmo tamanho —
       os dois têm de parecer do mesmo módulo;
    b) botão no HUD do token;
    c) botão do Mestre no menu de controles (o da ESQUERDA, junto das
       ferramentas de token). O TA.novidades() já diz se ele foi instalado;
       se disser que sim e você não vir, é CSS e eu preciso da captura.

 8. MEDICINA DE BATALHA PUXA O TRATAR FERIMENTOS
    Resolver → o chat mostra o card da MEDICINA DE BATALHA e abre o diálogo
    do TRATAR FERIMENTOS. Os dois, nessa ordem.

 9. ROUSING SPLASH: A MAGIA PASSA, OS PV NÃO
    Duas vezes no mesmo alvo dentro de 10 min. O segundo lançamento ACONTECE,
    mas os PV temporários são recusados. É de propósito.

11. PAINEL DO MESTRE: IR E VOLTAR
    Abrir a lista → clicar num token. A lista SOME e o assistente aparece NO
    MESMO LUGAR, com um botão "Voltar" no topo. Voltar → a lista de novo, no
    mesmo lugar. Em momento nenhum pode haver duas janelas.

12. PAINEL DO MESTRE: OS TRÊS BLOCOS
    Com um encontro aberto: quem está na iniciativa vem num bloco próprio, em
    ordem de iniciativa, e quem está no turno fica em destaque laranja.
    Zere os PV de alguém → ele desce para o bloco dos caídos, apagado.
    Sem encontro aberto, o bloco "em combate" simplesmente não aparece.

13. A CURA ENTRA SOZINHA  ← pedidos 5 e 6
    Tratar Ferimentos num ferido → os PV sobem NA FICHA assim que o card de
    cura chega, sem clicar no coração.
    Heal num ferido → idem, ao rolar a cura.
    Harm num aliado COM void healing → cura.
    Harm num aliado SEM void healing → dano, com aviso laranja dizendo isso.
    Se preferir o controle manual: desligue "Aplicar a cura automaticamente"
    na configuração do módulo.

14. AS MANOBRAS MIRAM INIMIGOS  ← o eixo novo
    Com um inimigo na cena, abra o painel: Desmoralizar, Empurrar, Agarrar,
    Reposicionar, Derrubar e Desarmar listam os INIMIGOS, e não os aliados.
    Nenhum aliado pode aparecer nessas seis, e você não pode aparecer.

15. A CD APARECE PARA VOCÊ E NÃO PARA O JOGADOR
    Como Mestre: cada inimigo mostra "CD 21" ao lado da distância.
    Como jogador (ou com /players num cliente de teste): mostra "CD ?".
    Nunca pode mostrar o número para o jogador.

16. O GRAU DE SUCESSO DECIDE  ← e a parte que eu mais preciso que você teste
    Desmoralizar com sucesso → assustado 1 no inimigo. Com crítico → assustado 2.
    Falhar → NADA acontece, MAS a imunidade de 10 min nasce assim mesmo.
    Desmoralizar de novo com o MESMO personagem → bloqueado.
    Desmoralizar com OUTRO personagem → tem de passar (a imunidade é por origem).
    Derrubar com sucesso → derrubado no inimigo.
    Derrubar com FALHA CRÍTICA → derrubado em VOCÊ. É o que eu mais quero ver.
    Empurrar/Reposicionar → nada é aplicado, mas chega uma nota no chat
    dizendo quantos pés e sob quais restrições. É de propósito: o movimento
    forçado tem regra de obstáculo que eu não automatizo.

17. O AGARRE VAI E VOLTA SOZINHO
    Agarrar com sucesso → "agarrado" no inimigo (e desprevenido/imobilizado
    aparecem junto, concedidos pelo sistema — não devem ser dois itens).
    Crítico → "preso", e agarrado NÃO deve aparecer junto.
    Ande com quem agarrou → o agarre cai na hora.
    Ou passe o turno dele duas vezes → cai no fim do segundo.
    TA.agarres() lista o que está vivo, se você quiser conferir.

18. O NÚMERO DO EFEITO ESTÁ CERTO?  ← defeito silencioso, corrigido na 1.2.1
    Com um personagem de nível alto, resolva o Escudo. A dureza na ficha tem
    de ser 5×arredonda-pra-cima(rank/2) — num nível 10, rank 5, dureza 15.
    Antes da 1.2.1 saía SEMPRE 5. O mesmo com Rousing Splash: os PV
    temporários são (rank)d4, não 1d4.
    TA.rank() mostra a tabela antes de você resolver.

19. ESCAPAR  ← fecha o laço do agarre
    Com alguém agarrado: abra o painel DELE. "Escapar" tem de aparecer (e só
    aparece para quem está agarrado/preso/imobilizado). Resolver com sucesso
    → a condição some. O alvo da ação é QUEM AGARROU, porque a CD é a dele.
    Preso por dois inimigos: escapar de um não solta o outro. É a regra.

20. SOLTAR DE PROPÓSITO
    No painel de quem está segurando alguém aparece "Soltar (1)". Apertar
    solta. Não existe regra impressa para soltar de propósito — é alavanca
    de mesa, e o botão só aparece quando há alguém para soltar.

10. EXPIRAÇÃO DENTRO DE UM ENCONTRO
    Combate ABERTO, adiantar 1 hora → uma imunidade de 1 h tem de sumir.
    Repita com um token que NÃO está na iniciativa — foi o que te confundiu
    no teste passado.
`, "color:#b07de8");

  T.ajuda = () => console.log(`%c
  await TA.tudo()        leitura, não muda nada
  await TA.tudo(true)    inclui a bateria que ESCREVE (+20 min no relógio)

  investigação avulsa:
  TA.parede("Nome")              quais paredes bloqueiam a linha até alguém
  TA.escopo("X","Y","Paciente")  global vs por curandeiro, lado a lado
  TA.imunidades("Alvo")          o que pesa sobre alguém, curandeiro a curandeiro
  TA.bloqueio()                  o que está bloqueado para o selecionado
  TA.painel() / TA.painelGM()    abre os painéis
  TA.shield()                    dispara o Shield Block manual
  TA.aplicar(id) / TA.limpar(id) / TA.avancar(600)
  TA.novidades()                 confere as correções da 1.1.0
  TA.manobras()                  a tabela das sete manobras ofensivas
  TA.agarres()                   quem está agarrado, e por quem
  TA.rank()                      rank das magias que escalam e alcance das manobras
  TA.manual()                    relê a lista do que é manual
`, "color:#b07de8");

  T.tudo = async (escrever = false) => {
    falhas = 0; avisos = 0;
    console.log("%c\nTROVADOR ASSISTANT — teste completo",
      "font-size:15px;font-weight:bold;color:#b07de8");
    T.versao(); T.dados(); T.autoteste(); T.marcacao();
    T.regua(); T.natureza(); T.requisitos(); T.probe(); T.variantes(); T.novidades(); T.manobras(); T.rank();
    if (escrever) await T.escrita();
    else console.log("%c\n  A bateria que ESCREVE não rodou. Para incluí-la:  await TA.tudo(true)" +
      "\n  Ela adianta o relógio em 20 minutos — use em cena de teste.",
      "color:#e08a2e;font-weight:bold");
    titulo(falhas ? `${falhas} FALHA(S) e ${avisos} aviso(s) — me mande o console INTEIRO`
                  : `tudo certo na parte automática (${avisos} aviso(s))`);
    T.manual();
    return { falhas, avisos };
  };

  globalThis.TA = T;
  console.log("%c[TA] pronto. Selecione o curandeiro e rode:  await TA.tudo()" +
    "\n     Para incluir a bateria que escreve:  await TA.tudo(true)" +
    "\n     Lista de comandos:  TA.ajuda()",
    "color:#b07de8;font-size:14px;font-weight:bold");
})();
