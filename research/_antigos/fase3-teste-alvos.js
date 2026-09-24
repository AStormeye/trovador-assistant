/* ============================================================================
 * Trovador Assistant — FASE 3: conferir a resolução de alvos
 * ----------------------------------------------------------------------------
 * COMO USAR: selecione o token de quem age e rode no console (F12):
 *     await TA3.tudo()
 *
 * SÓ LEITURA. Não aplica nada, não altera nada.
 *
 * A CENA DE TESTE importa. Na cena onde o Will rodou a FASE 0 todos os
 * personagens estavam adjacentes (5 ft), o que não exercita nada. Monte:
 *   - um alvo ADJACENTE;
 *   - um a 4 QUADRADOS NA DIAGONAL  -> tem de dar 30 ft (5+10+5+10);
 *   - um a 2 quadrados na diagonal   -> 15 ft normal, mas 10 ft para alcance 10;
 *   - um atrás de uma PAREDE sólida;
 *   - se possível, um inimigo (para confirmar que ele nem aparece em ação
 *     que só vale para aliados).
 * ==========================================================================*/
(() => {
  const api = () => game.modules.get("trovador-assistant")?.api;
  const T = {};

  /** Specs de exemplo, cobrindo as formas que o catálogo vai usar. */
  const SPECS = {
    "Treat Wounds (toque, aliados)": {
      rangeType: "touch", allyOnly: true, allowSelf: true,
      // Ward Medic: 2/4/8 alvos conforme a proficiência em Medicine.
      maxTargets: { base: 1, scaling: [
        { when: "proficiency:medicine:expert",    value: 2 },
        { when: "proficiency:medicine:master",    value: 4 },
        { when: "proficiency:medicine:legendary", value: 8 },
      ] },
    },
    "Soothe (30 ft, alvo disposto)": {
      rangeType: "ranged", rangeFeet: 30, allyOnly: true,
      allowSelf: true, requiresWilling: true,
    },
    "Heroism (toque, com linha de efeito)": {
      rangeType: "touch", allyOnly: true, allowSelf: true,
      requiresLineOfEffect: true,
    },
    "Refocus (só em si)": { rangeType: "self", allowSelf: true, allyOnly: false },
    "Bless (emanação 15 ft, inclui você)": {
      rangeType: "emanation", rangeFeet: 15, allyOnly: true, allowSelf: true,
    },
  };

  T.um = (nome) => {
    const origem = canvas.tokens?.controlled?.[0];
    if (!origem) return console.warn("[TA3] selecione um token.");
    const r = api().targets.resolve(origem, SPECS[nome]);
    console.log(`%c${nome}`, "color:#b07de8;font-weight:bold",
                `— alcance ${r.alcance} ${canvas.grid.units}, até ${r.maxAlvos} alvo(s)`);
    console.table(r.candidatos.map((c) => ({
      alvo: c.name,
      distância: c.isSelf ? "(você)" : `${c.distance} ${canvas.grid.units}`,
      estado: c.status,
      bloqueado: c.blocked,
      motivo: c.reason ?? "",
    })));
    return r;
  };

  /** Confere a régua do módulo contra a do próprio sistema, alvo a alvo. */
  T.distancias = () => {
    const origem = canvas.tokens?.controlled?.[0];
    if (!origem) return console.warn("[TA3] selecione um token.");
    const outros = canvas.tokens.placeables.filter((x) => x !== origem && x.actor);
    console.log("%c[TA3] régua do módulo x régua do sistema", "color:#e08a2e;font-weight:bold");
    console.table(outros.map((alvo) => ({
      alvo: alvo.name,
      "módulo": api().adapter.measureDistance(origem, alvo),
      "sistema (distanceTo)": typeof origem.distanceTo === "function" ? origem.distanceTo(alvo) : "—",
      "com alcance 10": api().adapter.measureDistance(origem, alvo, { reach: 10 }),
      "linha de efeito": api().adapter.hasLineOfEffect(origem, alvo) ? "livre" : "BLOQUEADA",
      aliado: api().adapter.isAlly(origem.actor, alvo.actor),
    })));
    console.log("Esperado: as duas primeiras colunas IGUAIS em todas as linhas.");
  };

  T.tudo = async () => {
    const origem = canvas.tokens?.controlled?.[0];
    if (!origem) return console.warn("[TA3] selecione o token de quem age.");
    if (!api()) return console.warn("[TA3] módulo não está ativo.");
    const a = api().adapter;
    const u = canvas.grid.units;
    console.log(`%c[TA3] origem: ${origem.name}`, "color:#b07de8;font-size:13px;font-weight:bold");
    console.table([{
      "reach usado para toque": `${a.getUnarmedReach(origem)} ${u}`,
      "getReach interact": origem.actor?.getReach?.({ action: "interact" }),
      "getReach attack (NÃO usar)": origem.actor?.getReach?.({ action: "attack" }),
      "tokens no universo": a.getUniverse(origem).length,
      "tokens na cena": canvas.tokens.placeables.filter((t) => t.actor).length,
      "Medicine": a.getProficiencyRank(origem.actor, "medicine"),
    }]);
    console.log("%c[TA3] alliance de cada token (party / opposition / null = neutro)",
                "color:#e08a2e;font-weight:bold");
    console.table(canvas.tokens.placeables.filter((t) => t.actor).map((t) => ({
      token: t.name,
      alliance: t.actor.alliance ?? "neutro (null)",
      "conta como aliado": a.isAlly(origem.actor, t.actor),
      "conta como disposto": a.isWilling(origem.actor, t.actor),
    })));
    T.distancias();
    for (const nome of Object.keys(SPECS)) T.um(nome);
    console.log("%c[TA3] fim. Confira: (1) as duas réguas batem; (2) 4 diagonais = 30 ft; " +
                "(3) com alcance 10, 2 diagonais entram; (4) quem está atrás de parede aparece " +
                "como no-line-of-effect só no Heroism; (5) inimigos não aparecem nas ações de aliado.",
                "color:#1a9c5b");
  };

  /**
   * Por que um alvo está BLOQUEADO: nomeia as paredes que atrapalham.
   *
   * Existe porque eu não consigo ver a cena daqui. "BLOQUEADA" pode ser a
   * geometria funcionando (há mesmo uma parede) ou um falso positivo do teste.
   * Esta função mostra a parede: coordenadas, se bloqueia movimento, se é porta
   * e se está aberta.
   *
   *   TA3.parede("Nyssara")
   */
  T.parede = (nomeAlvo) => {
    const origem = canvas.tokens?.controlled?.[0];
    if (!origem) return console.warn("[TA3] selecione o token de quem age.");
    const alvo = canvas.tokens.placeables.find(
      (t) => t.actor && (t.name === nomeAlvo || t.name.toLowerCase().startsWith(String(nomeAlvo).toLowerCase())));
    if (!alvo) return console.warn(`[TA3] token "${nomeAlvo}" não encontrado na cena.`);

    const pontos = (tk) => {
      const r = tk.mechanicalBounds ?? tk.bounds;
      const saida = [{ x: tk.center.x, y: tk.center.y, rotulo: "centro" }];
      if (!r) return saida;
      const recuo = Math.min((canvas.grid?.size ?? 100) * 0.2, r.width / 4, r.height / 4);
      saida.push(
        { x: r.left + recuo,  y: r.top + recuo,    rotulo: "sup-esq" },
        { x: r.right - recuo, y: r.top + recuo,    rotulo: "sup-dir" },
        { x: r.left + recuo,  y: r.bottom - recuo, rotulo: "inf-esq" },
        { x: r.right - recuo, y: r.bottom - recuo, rotulo: "inf-dir" },
      );
      return saida;
    };

    const backend = CONFIG.Canvas?.polygonBackends?.move;
    const ESTADO_PORTA = { 0: "fechada", 1: "ABERTA", 2: "trancada" };
    const TIPO_PORTA = { 0: "não é porta", 1: "porta", 2: "porta secreta" };

    let livres = 0, bloqueados = 0;
    const culpadas = new Map();

    for (const de of pontos(origem)) {
      for (const para of pontos(alvo)) {
        const colide = backend.testCollision(de, para, { type: "move", mode: "any" });
        if (!colide) { livres++; continue; }
        bloqueados++;
        for (const w of canvas.walls.placeables) {
          const c = w.document.c;
          const a = { x: c[0], y: c[1] }, b = { x: c[2], y: c[3] };
          if (!foundry.utils.lineSegmentIntersects(de, para, a, b)) continue;
          const atual = culpadas.get(w.id) ?? {
            parede: w.id,
            de: `(${Math.round(c[0])}, ${Math.round(c[1])})`,
            ate: `(${Math.round(c[2])}, ${Math.round(c[3])})`,
            "bloqueia movimento": w.document.move ? "sim" : "NÃO",
            porta: TIPO_PORTA[w.document.door] ?? w.document.door,
            estado: ESTADO_PORTA[w.document.ds] ?? w.document.ds,
            raios: 0,
          };
          atual.raios++;
          culpadas.set(w.id, atual);
        }
      }
    }

    const dist = api().adapter.measureDistance(origem, alvo);
    console.log(`%c[TA3] ${origem.name} → ${alvo.name} · ${dist} ${canvas.grid.units}`,
                "color:#b07de8;font-weight:bold");
    console.log(`raios livres: ${livres} · bloqueados: ${bloqueados} · veredito: ` +
                (livres > 0 ? "TEM linha de efeito" : "SEM linha de efeito"));
    if (!culpadas.size) {
      console.log("Nenhuma parede intersecta os raios — se deu bloqueado, o problema é outro.");
    } else {
      console.table([...culpadas.values()]);
      console.log("Confira no mapa se essas paredes existem mesmo entre os dois. " +
                  "Uma parede com 'bloqueia movimento: NÃO' NÃO deveria bloquear — se aparecer, é defeito meu.");
    }
    return { livres, bloqueados, paredes: [...culpadas.values()] };
  };

  T.SPECS = SPECS;
  globalThis.TA3 = T;
  console.log("%c[TA3] pronto. Selecione um token e rode:  await TA3.tudo()\nPara investigar um bloqueio:  TA3.parede(\"Nyssara\")", "color:#b07de8;font-size:14px;font-weight:bold");
})();
