/* ============================================================================
 * Trovador Assistant — FASE 0: diagnóstico do ambiente e da ponte de tempo
 * ----------------------------------------------------------------------------
 * COMO USAR (como GM, num mundo PF2e já carregado):
 *   1. F12 → aba Console → cole este arquivo inteiro → Enter.
 *   2. Rode:  await TA0.tudo()
 *   3. Copie o relatório que aparecer (ele também vai para a área de
 *      transferência) e cole de volta na conversa.
 *
 * Este script é SOMENTE LEITURA, com duas exceções que ele avisa antes e
 * desfaz depois: o teste de relógio (avança e volta o worldTime) e o teste de
 * efeito (cria e apaga um efeito num ator de teste).
 * ==========================================================================*/
(() => {
  const L = [];
  const push = (s = "") => L.push(s);
  const h = (t) => { push(""); push(`## ${t}`); push(""); };
  const row = (k, v, veredito = "") => push(`| ${k} | ${v} | ${veredito} |`);
  const head = () => { push("| item | valor | veredito |"); push("|---|---|---|"); };
  const ok = "✅", warn = "⚠️", bad = "❌", info = "ℹ️";
  const safe = (fn, fallback = "—") => { try { const v = fn(); return v === undefined || v === null ? fallback : v; } catch (e) { return `ERRO: ${e.message}`; } };
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));

  const TA0 = {};

  // ---------------------------------------------------------------- versões
  TA0.versoes = () => {
    h("1. Versões");
    head();
    row("Foundry `game.version`", safe(() => game.version));
    row("Geração `game.release.generation`", safe(() => game.release.generation));
    row("Sistema", safe(() => `${game.system.id} ${game.system.version}`));
    const gen = safe(() => Number(game.release.generation), 0);
    const sysMajor = safe(() => Number(String(game.system.version).split(".")[0]), 0);
    let v = info + " conferir contra A12";
    if (gen === 14 && sysMajor >= 8) v = ok + " bate com a pesquisa (PF2e 8.x = v14)";
    else if (gen === 13 && sysMajor === 7) v = ok + " linha v13/PF2e 7.x — ajustar compatibility";
    else v = warn + " combinação inesperada → GATE G1";
    row("Alvo de compatibilidade", `min ${gen} / verified ${gen}`, v);
    row("É GM?", safe(() => game.user.isGM), safe(() => game.user.isGM) ? ok : bad + " rode como GM");
    row("GM ativo eleito é você?", safe(() => game.users.activeGM === game.user));
  };

  // ---------------------------------------------------------------- módulos
  TA0.modulos = () => {
    h("2. Módulos ativos");
    const ativos = safe(() => [...game.modules].filter(m => m.active)
      .map(m => `${m.id}@${m.version}`).sort(), []);
    push("```");
    push(Array.isArray(ativos) ? ativos.join("\n") : String(ativos));
    push("```");

    h("2.1 Calendários e concorrentes detectados");
    head();
    const det = (label, teste) => { const r = safe(teste, false); row(label, r ? "presente" : "ausente", r ? info : ""); };
    det("`window.EionDayNight` (seu fork)", () => !!globalThis.EionDayNight);
    det("`window.PhilsDayNightCycle`", () => !!globalThis.PhilsDayNightCycle);
    det("`game.seasonsStars` (Seasons & Stars)", () => !!game.seasonsStars);
    det("`SimpleCalendar.api`", () => !!globalThis.SimpleCalendar?.api);
    det("socketlib", () => !!globalThis.socketlib);
    for (const id of ["pf2e-toolbelt", "xdy-pf2e-workbench", "pf2e-automations",
                      "pf2e-action-support", "times-up", "about-time",
                      "pf2e-exploration-effects", "trovador-shapeshift"]) {
      det(`\`${id}\``, () => !!game.modules.get(id)?.active);
    }
  };

  // ---------------------------------------------------------------- settings
  TA0.settings = () => {
    h("3. Settings que o módulo depende");
    head();
    const rem = safe(() => game.pf2e?.settings?.automation?.removeEffects);
    row("`pf2e.automation.removeExpiredEffects`", String(rem),
        rem === true ? ok : bad + " LIGUE — sem isso efeitos vencidos ficam no ator (A5)");
    const iwr = safe(() => game.pf2e?.settings?.iwr);
    row("`pf2e.automation.iwr`", String(iwr),
        iwr === true ? ok : warn + " sem isso o sistema não bloqueia por imunidade");
    const rt = safe(() => CONFIG.time.roundTime);
    row("`CONFIG.time.roundTime`", String(rt),
        rt === 6 ? ok + " rodada = 6s (A1)" : bad + " rodadas NÃO vão avançar o relógio");
    row("`pf2e.automation.flanking`", safe(() => game.pf2e?.settings?.automation?.flanking));
    row("`pf2e.automation.reachEnforcement`", safe(() => game.pf2e?.settings?.automation?.reachEnforcement));
  };

  // ---------------------------------------------------------------- calendário
  TA0.calendario = () => {
    h("4. Calendário e unidades de tempo");
    head();
    row("`game.time.worldTime`", safe(() => game.time.worldTime));
    const d = safe(() => game.time.calendar?.days, null);
    if (d && typeof d === "object") {
      row("secondsPerMinute", d.secondsPerMinute ?? "—");
      row("minutesPerHour", d.minutesPerHour ?? "—");
      row("hoursPerDay", d.hoursPerDay ?? "—");
      row("daysPerYear", d.daysPerYear ?? "—");
      row("unidades legíveis?", "sim", ok + " use sempre estas, nunca 3600 fixo");
    } else {
      row("`game.time.calendar.days`", String(d), bad + " TimeService precisa de fallback");
    }
    row("nome do calendário", safe(() => game.time.calendar?.name ?? game.time.calendar?.config?.name));
    row("`game.time.components`", safe(() => JSON.stringify(game.time.components)));
    row("`calendar.format()`", safe(() => game.time.calendar.format(game.time.worldTime)));
    push("");
    push("> Calendário de Eion esperado: 8 meses, 360 dias/ano, semana de 10 dias.");
  };

  // ------------------------------------------------- ponte: relógio do Foundry
  TA0.testeRelogio = async () => {
    h("5. Teste A — `game.time.advance()` move o relógio?");
    head();
    const antes = game.time.worldTime;
    try {
      await game.time.advance(600);
      await sleep(300);
      const depois = game.time.worldTime;
      const delta = depois - antes;
      row("antes → depois", `${antes} → ${depois}`);
      row("delta esperado 600", String(delta), delta === 600 ? ok : bad);
      await game.time.advance(-delta);
      await sleep(300);
      row("restaurado?", String(game.time.worldTime === antes),
          game.time.worldTime === antes ? ok : warn + ` corrija manualmente para ${antes}`);
    } catch (e) { row("erro", e.message, bad); }
  };

  // ------------------------------------- ponte: o SEU calendário move o relógio?
  TA0.marcar = () => {
    TA0._marca = { worldTime: game.time.worldTime, quando: Date.now() };
    console.log(`%c[TA0] marcado worldTime = ${TA0._marca.worldTime}. Agora AVANCE 10 MINUTOS PELO SEU CALENDÁRIO (EionDayNight) e rode: TA0.conferir()`,
                "color:#b07de8;font-weight:bold");
    return TA0._marca;
  };
  TA0.conferir = () => {
    if (!TA0._marca) return console.warn("[TA0] rode TA0.marcar() antes.");
    const delta = game.time.worldTime - TA0._marca.worldTime;
    const veredito = delta === 600 ? "✅ o calendário ESCREVE em core.time — pedido 5 já funciona nativamente"
      : delta === 0 ? "❌ o calendário NÃO move o worldTime — é a causa do pedido 5; o shim entra no escopo (FASE 2)"
      : `⚠️ moveu ${delta}s em vez de 600 — investigar`;
    const txt = `\n### 6. Teste B — o SEU calendário move o \`worldTime\`?\n\n| item | valor |\n|---|---|\n| worldTime marcado | ${TA0._marca.worldTime} |\n| worldTime agora | ${game.time.worldTime} |\n| delta | ${delta} |\n| **veredito** | **${veredito}** |\n`;
    console.log(txt);
    TA0._resultadoB = txt;
    return veredito;
  };

  // ------------------------------------------------------------------ efeitos
  TA0.testeEfeito = async () => {
    h("7. Teste C — efeito de imunidade expira com o relógio?");
    head();
    const UUID = `Compendium.${game.system.id}.feat-effects.Item.Lb4q2bBAgxamtix5`;
    const alvo = game.user.character ?? game.actors.party?.members?.[0] ?? canvas.tokens?.controlled?.[0]?.actor;
    if (!alvo) { row("ator de teste", "não encontrado", bad + " selecione um token e repita"); return; }
    row("ator de teste", alvo.name);
    const antes = game.time.worldTime;
    try {
      const doc = await fromUuid(UUID);
      row("`Effect: Treat Wounds Immunity` no compêndio", doc ? doc.name : "NÃO ENCONTRADO", doc ? ok : bad);
      if (!doc) return;
      row("duração declarada", `${doc.system.duration.value} ${doc.system.duration.unit}`);
      const [criado] = await alvo.createEmbeddedDocuments("Item", [doc.toObject()]);
      row("criado no ator", criado ? "sim" : "não", criado ? ok : bad);
      row("`sourceId` lido de volta", safe(() => criado.sourceId),
          safe(() => criado.sourceId) === UUID ? ok : warn + " chave estável divergente");
      await game.time.advance(3600); await sleep(600);
      const aindaLa = alvo.items.get(criado.id);
      const expirado = safe(() => aindaLa?.isExpired);
      row("depois de +1h: ainda no ator?", aindaLa ? "sim" : "não",
          aindaLa ? warn + ` (isExpired=${expirado}) — removeExpiredEffects provavelmente off` : ok + " removido pelo EffectTracker");
      if (aindaLa) await aindaLa.delete();
      await game.time.advance(-3600); await sleep(300);
      row("relógio restaurado?", String(game.time.worldTime === antes),
          game.time.worldTime === antes ? ok : warn + ` corrija para ${antes}`);
    } catch (e) { row("erro", e.message, bad); try { await game.time.set(antes); } catch {} }
  };

  // -------------------------------------------------------------- party/alvos
  TA0.party = () => {
    h("8. Party e alvos");
    head();
    const p = safe(() => game.actors.party, null);
    row("`game.actors.party`", p ? p.name : "NENHUMA", p ? ok : bad + " TargetResolver precisa de uma party ativa");
    if (p) {
      row("membros", safe(() => p.members.map(m => m.name).join(", ")));
      row("membros com token na cena", safe(() =>
        p.members.filter(m => m.getActiveTokens(true, true).length).map(m => m.name).join(", ") || "nenhum"));
    }
    const t = safe(() => canvas.tokens?.controlled?.[0], null);
    row("token selecionado", t ? t.name : "nenhum");
    row("`token.distanceTo` existe?", safe(() => typeof t?.distanceTo === "function"),
        safe(() => typeof t?.distanceTo === "function") ? ok : warn + " usar implementação própria");
    if (t && p) {
      const dists = safe(() => p.members.flatMap(m => m.getActiveTokens(true, false))
        .filter(x => x !== t).map(x => `${x.name}: ${t.distanceTo(x)} ft`).join(" · "), "—");
      row("distâncias medidas", dists);
      row("reach desarmado da origem", safe(() => t.actor?.getReach?.({ action: "attack" })));
    }
    row("grid", safe(() => `${canvas.grid?.type} / ${canvas.grid?.distance} por quadrado`));
  };

  // ------------------------------------------------------------------- final
  TA0.tudo = async () => {
    L.length = 0;
    push("# FASE 0 — Diagnóstico Trovador Assistant");
    push("");
    push(`Mundo: **${game.world.id}** · gerado em ${new Date().toISOString()}`);
    TA0.versoes(); TA0.modulos(); TA0.settings(); TA0.calendario();
    await TA0.testeRelogio();
    await TA0.testeEfeito();
    TA0.party();
    push("");
    push("## 6. Teste B — o SEU calendário move o `worldTime`?");
    push("");
    push("Não é automático. Rode `TA0.marcar()`, avance **10 minutos** pelo seu");
    push("calendário (EionDayNight), depois `TA0.conferir()` e cole o resultado aqui.");
    push("");
    push("## 9. Teste D — rodada de combate (manual)");
    push("");
    push("Inicie um combate, anote `game.time.worldTime`, passe uma rodada completa");
    push("e confira se avançou **6 segundos** por turno/rodada.");
    const txt = L.join("\n");
    console.log(txt);
    try { await navigator.clipboard.writeText(txt); console.log("%c[TA0] relatório copiado para a área de transferência.", "color:#1a9c5b;font-weight:bold"); } catch {}
    return txt;
  };

  globalThis.TA0 = TA0;
  console.log("%c[TA0] pronto. Rode:  await TA0.tudo()", "color:#b07de8;font-size:14px;font-weight:bold");
})();
