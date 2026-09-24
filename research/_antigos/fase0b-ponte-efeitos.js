/* ============================================================================
 * Trovador Assistant — FASE 0b: por que o efeito não expira "com as horas"?
 * ----------------------------------------------------------------------------
 * Isola as hipóteses H1–H4 de research/04_ambiente.md.
 *
 * COMO USAR (GM, mundo PF2e):
 *   1. Selecione um token de um personagem da party.
 *   2. F12 → Console → cole este arquivo → Enter.
 *   3. Rode:  await TA0B.tudo()
 *   4. Depois siga a instrução do TESTE 3 (avançar 1h pelo calendário) e rode
 *      TA0B.conferir().  Cole tudo aqui.
 *
 * Cria e apaga um efeito de teste; avança e restaura o relógio. Nada permanente.
 * ==========================================================================*/
(() => {
  const UUID = `Compendium.${game.system.id}.feat-effects.Item.Lb4q2bBAgxamtix5`;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const L = [];
  const p = (s = "") => { L.push(s); };
  const tabela = (...linhas) => { p("| item | valor |"); p("|---|---|"); linhas.forEach(l => p(l)); };
  const T = {};

  // ---- instrumentação permanente do hook, para ver se ele dispara de verdade
  T._log = [];
  if (!T._hookId) {
    T._hookId = Hooks.on("updateWorldTime", (wt, dt, opts, userId) => {
      const reg = { wt, dt, combat: game.combat?.started ?? false,
                    user: game.users.get(userId)?.name ?? userId, t: Date.now() };
      T._log.push(reg);
      console.log(`%c[TA0B] updateWorldTime → dt=${dt} combate_iniciado=${reg.combat} por=${reg.user}`,
                  "color:#e08a2e;font-weight:bold");
    });
  }

  const estadoEfeito = (ef) => ef
    ? `presente · isExpired=${ef.isExpired} · restante=${Math.round(ef.remainingDuration?.remaining ?? NaN)}s`
    : "REMOVIDO";

  const criar = async (ator) => {
    const doc = await fromUuid(UUID);
    const [e] = await ator.createEmbeddedDocuments("Item", [doc.toObject()]);
    return ator.items.get(e.id);
  };

  T.contexto = () => {
    p("# FASE 0b — por que o efeito não expira?");
    p("");
    p(`Mundo **${game.world.id}** · ${new Date().toISOString()}`);
    p("");
    p("## 0. Contexto");
    p("");
    const combates = game.combats.contents.map(c =>
      `${c.scene?.name ?? "sem cena"}: iniciado=${c.started} rodada=${c.round} ativo=${c.active}`);
    tabela(
      `| \`game.combat\` | ${game.combat ? `existe (started=${game.combat.started})` : "nenhum"} |`,
      `| encontros no mundo | ${combates.length ? combates.join(" · ") : "nenhum"} |`,
      `| **H1 em vigor agora?** | **${game.combat?.started ? "SIM — o PF2e NÃO vai expirar nada por tempo" : "não"}** |`,
      `| \`worldTime\` | ${game.time.worldTime} |`,
      `| token selecionado | ${canvas.tokens?.controlled?.[0]?.name ?? "NENHUM (selecione um!)"} |`,
    );
  };

  // TESTE 1 — fora de combate, avanço programático (deve expirar)
  T.teste1 = async (ator) => {
    p(""); p("## 1. Fora de combate, `game.time.advance(3600)`"); p("");
    if (game.combat?.started) { p("> PULADO: há combate iniciado. Encerre o combate e repita."); return; }
    const t0 = game.time.worldTime;
    const ef = await criar(ator);
    const antes = estadoEfeito(ef);
    await game.time.advance(3600); await sleep(800);
    const depois = estadoEfeito(ator.items.get(ef.id));
    tabela(`| antes | ${antes} |`, `| depois de +1h | ${depois} |`,
           `| **veredito** | **${ator.items.get(ef.id) ? "❌ NÃO expirou" : "✅ expirou"}** |`);
    await ator.items.get(ef.id)?.delete();
    await game.time.advance(t0 - game.time.worldTime); await sleep(300);
  };

  // TESTE 2 — COM combate iniciado, avanço programático (a hipótese H1)
  T.teste2 = async (ator) => {
    p(""); p("## 2. COM combate iniciado, `game.time.advance(3600)` — hipótese H1"); p("");
    let criado = false, cbt = game.combat;
    const t0 = game.time.worldTime;
    try {
      if (!cbt?.started) {
        const tk = canvas.tokens?.controlled?.[0];
        if (!tk) { p("> PULADO: selecione um token para eu poder criar um combate de teste."); return; }
        cbt = await Combat.create({ scene: canvas.scene.id, active: true });
        await cbt.createEmbeddedDocuments("Combatant", [{ tokenId: tk.id, actorId: tk.actor.id, initiative: 10 }]);
        await cbt.startCombat(); await sleep(400);
        criado = true;
      }
      const ef = await criar(ator);
      await game.time.advance(3600); await sleep(800);
      const sobrou = !!ator.items.get(ef.id);
      tabela(`| combate iniciado | ${game.combat?.started} |`,
             `| depois de +1h | ${estadoEfeito(ator.items.get(ef.id))} |`,
             `| **veredito** | **${sobrou ? "❌ NÃO expirou → H1 CONFIRMADA" : "✅ expirou (H1 descartada)"}** |`);
      await ator.items.get(ef.id)?.delete();
    } catch (e) { p(`> erro: ${e.message}`); }
    finally {
      if (criado && cbt) await cbt.delete().catch(() => {});
      await game.time.advance(t0 - game.time.worldTime).catch(() => {}); await sleep(300);
    }
  };

  // TESTE 3 — avanço pelo calendário do Will (manual) — hipótese H2
  T.teste3preparar = async () => {
    const ator = canvas.tokens?.controlled?.[0]?.actor
              ?? game.user.character ?? game.actors.party?.members?.[0];
    if (!ator) return console.warn("[TA0B] selecione um token.");
    T._log.length = 0;
    T._t3 = { ator, t0: game.time.worldTime, efeito: await criar(ator),
              combate: game.combat?.started ?? false };
    console.log(`%c[TA0B] efeito criado em ${ator.name}. AGORA avance 1 HORA pelo calendário do Eion e rode: TA0B.teste3conferir()`,
                "color:#b07de8;font-size:14px;font-weight:bold");
  };
  T.teste3conferir = async () => {
    if (!T._t3) return console.warn("[TA0B] rode TA0B.teste3preparar() antes.");
    const { ator, t0, efeito, combate } = T._t3;
    const atual = ator.items.get(efeito.id);
    const delta = game.time.worldTime - t0;
    const txt = [
      "", "## 3. Avanço de 1 hora PELO CALENDÁRIO do Eion — hipótese H2", "",
      "| item | valor |", "|---|---|",
      `| combate iniciado durante o teste | ${combate} |`,
      `| delta de worldTime | ${delta} (esperado 3600) |`,
      `| hooks \`updateWorldTime\` capturados | ${T._log.length} → ${JSON.stringify(T._log.map(x => ({dt: x.dt, combate: x.combat})))} |`,
      `| efeito | ${estadoEfeito(atual)} |`,
      `| **veredito** | **${!atual ? "✅ expirou — o caminho do calendário funciona"
          : T._log.length === 0 ? "❌ o hook updateWorldTime NÃO disparou → H2 CONFIRMADA"
          : combate ? "❌ não expirou, mas havia COMBATE → H1"
          : "❌ hook disparou, sem combate, e mesmo assim não expirou → investigar H3/H4"}** |`,
      "",
    ].join("\n");
    console.log(txt);
    await atual?.delete();
    T._t3 = null;
    return txt;
  };

  // TESTE 4 — coerência dos efeitos que JÁ existem nos atores da party
  T.teste4 = () => {
    p(""); p("## 4. Efeitos vencidos ainda presentes nos atores (H3/H4)"); p("");
    const linhas = [];
    for (const m of (game.actors.party?.members ?? [])) {
      for (const e of m.itemTypes.effect) {
        const r = e.remainingDuration;
        if (r?.expired || (r?.remaining ?? 1) <= 0) {
          linhas.push(`| ${m.name} | ${e.name} | start=${e.system.start?.value} · dur=${e.system.duration.value} ${e.system.duration.unit} · restante=${Math.round(r.remaining)}s |`);
        }
      }
    }
    if (!linhas.length) { p("Nenhum efeito vencido pendurado. ✅"); return; }
    p("| ator | efeito | dados |"); p("|---|---|---|"); linhas.forEach(l => p(l));
    p("");
    p("> Efeitos vencidos que sobraram indicam que o `refresh` não rodou no momento certo.");
  };

  // TESTE 5 — o falso negativo do distanceTo
  T.teste5 = () => {
    p(""); p("## 5. Medição de distância (repetindo com token selecionado)"); p("");
    const t = canvas.tokens?.controlled?.[0];
    if (!t) { p("> selecione um token."); return; }
    const outros = (game.actors.party?.members ?? [])
      .flatMap(m => m.getActiveTokens(true, false)).filter(x => x !== t);
    tabela(
      `| \`typeof token.distanceTo\` | ${typeof t.distanceTo} |`,
      `| reach desarmado | ${t.actor?.getReach?.({ action: "attack" })} |`,
      `| distâncias | ${outros.map(x => `${x.name}: ${t.distanceTo(x)} ft`).join(" · ") || "—"} |`,
      `| com reach 10 | ${outros.map(x => `${x.name}: ${t.distanceTo(x, { reach: 10 })} ft`).join(" · ") || "—"} |`,
    );
  };

  T.tudo = async () => {
    L.length = 0;
    const ator = canvas.tokens?.controlled?.[0]?.actor
              ?? game.user.character ?? game.actors.party?.members?.[0];
    if (!ator) return console.warn("[TA0B] selecione um token de um personagem.");
    T.contexto();
    await T.teste1(ator);
    await T.teste2(ator);
    T.teste4();
    T.teste5();
    p(""); p("## 3. (pendente) Avanço pelo calendário");
    p("");
    p("Rode `await TA0B.teste3preparar()`, avance **1 hora** no calendário do Eion,");
    p("depois `await TA0B.teste3conferir()`.");
    const txt = L.join("\n");
    console.log(txt);
    try { await navigator.clipboard.writeText(txt); console.log("%c[TA0B] copiado.", "color:#1a9c5b"); } catch {}
    return txt;
  };

  globalThis.TA0B = T;
  console.log("%c[TA0B] pronto (hook instrumentado). Rode:  await TA0B.tudo()", "color:#b07de8;font-size:14px;font-weight:bold");
})();
