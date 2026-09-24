/* ============================================================================
 * Trovador Assistant — FASE 4: conferir imunidades, recargas e o painel
 * ----------------------------------------------------------------------------
 * COMO USAR: cole no console (F12) com um token selecionado e rode:
 *     TA4.ajuda()
 *
 * DIFERENÇA IMPORTANTE PARA O TA3: este roteiro ESCREVE. As funções `aplicar`
 * e `limpar` mexem em efeitos de verdade nos atores. As que só leem estão
 * marcadas [leitura]. Use numa cena de teste, não na sessão de sábado.
 *
 * O QUE A FASE 4 PRECISA PROVAR (workflow/FASE_4_cooldowns.md):
 *   1. Tratar Ferimentos é imunidade GLOBAL: curandeiro X trata A, e o
 *      curandeiro Y TAMBÉM fica impedido de tratar A.
 *   2. Medicina de Batalha é POR CURANDEIRO: X usa em A, Y ainda pode usar.
 *   3. Escudo: lançar e deixar expirar NÃO gera recarga; bloquear gera 10 min.
 *   4. O tempo consome de verdade: adiantar o relógio faz a imunidade sumir.
 * ==========================================================================*/
(() => {
  const api = () => game.modules.get("trovador-assistant")?.api;
  const T = {};

  const ator = (nome) => {
    if (!nome) {
      const tk = canvas.tokens.controlled[0];
      if (!tk) { console.warn("[TA4] selecione um token, ou passe o nome."); return null; }
      return tk.actor;
    }
    const tk = canvas.tokens.placeables.find((t) =>
      t.name.toLowerCase().includes(String(nome).toLowerCase()));
    if (!tk) { console.warn(`[TA4] não achei token "${nome}" nesta cena.`); return null; }
    return tk.actor;
  };

  T.ajuda = () => {
    console.log(`%c[TA4] roteiro da FASE 4

[leitura] TA4.catalogo()            — o que o catálogo carregou
[leitura] TA4.definicoes()          — as definições de cooldown, já resolvidas
[leitura] TA4.estado("Alvo")        — o que está em vigor sobre alguém
[leitura] TA4.escopo("X","Y","A")   — global vs per-origin, lado a lado
[leitura] TA4.painel()              — abre o painel no token selecionado

  ESCREVE  TA4.aplicar("treat-wounds-immunity", "Curandeiro", "Paciente")
  ESCREVE  TA4.limpar("treat-wounds-immunity", "Curandeiro", "Paciente")
  ESCREVE  TA4.shield()             — dispara o Shield Block manual
  ESCREVE  TA4.avancar(600)         — adianta o relógio (10 min)

  ROTEIRO  await TA4.roteiro("Curandeiro", "Outro", "Paciente")
           — faz a sequência 1 e 2 inteira e imprime o veredito.`,
      "color:#b07de8;font-size:13px");
  };

  // --- leitura --------------------------------------------------------------

  T.catalogo = () => {
    const c = api()?.catalog;
    const linhas = c.ativas.map((a) => ({
      id: a.id,
      nome: game.i18n.localize(a.label ?? a.id),
      alcance: a.targeting?.rangeType,
      cooldowns: (a.cooldowns ?? []).join(", ") || "—",
      modo: a.activity?.mode ?? "—",
    }));
    console.table(linhas);
    return linhas;
  };

  T.definicoes = (origemNome, alvoNome) => {
    const reg = api()?.cooldowns;
    const adaptador = api()?.adapter;
    const origem = ator(origemNome);
    const alvo = alvoNome ? ator(alvoNome) : origem;
    const linhas = reg.ids.map((id) => {
      const d = reg.efetiva(id, { origem, alvo, adaptador });
      return {
        id,
        escopo: d.scope,
        portador: d.appliesTo === "origin" ? "quem age" : "o alvo",
        duracao: `${d.durationSeconds}s`,
        ancora: d.anchor ?? "agora",
      };
    });
    console.table(linhas);
    return linhas;
  };

  T.estado = (alvoNome, origemNome) => {
    const reg = api()?.cooldowns;
    const adaptador = api()?.adapter;
    const alvo = ator(alvoNome);
    const origem = ator(origemNome);
    if (!alvo || !origem) return null;
    const linhas = reg.ids.map((id) => {
      const c = reg.consultar(id, { origem, alvo, adaptador });
      return {
        id,
        ativo: c.ativo ? "SIM" : "não",
        escopo: c.escopo,
        termina: c.endsAt != null ? api().time.format(c.endsAt) : "—",
        falta: c.restante != null ? api().time.formatDuration(Math.max(0, c.restante)) : "—",
      };
    });
    console.log(`%cestado de ${alvo.name} (origem: ${origem.name})`, "font-weight:bold");
    console.table(linhas);
    return linhas;
  };

  /**
   * O teste que separa global de per-origin numa tabela só: a MESMA imunidade,
   * consultada por dois curandeiros diferentes sobre o mesmo paciente.
   */
  T.escopo = (curandeiroA, curandeiroB, pacienteNome) => {
    const reg = api()?.cooldowns;
    const adaptador = api()?.adapter;
    const X = ator(curandeiroA), Y = ator(curandeiroB), A = ator(pacienteNome);
    if (!X || !Y || !A) return null;
    const linhas = reg.ids.map((id) => {
      const porX = reg.consultar(id, { origem: X, alvo: A, adaptador });
      const porY = reg.consultar(id, { origem: Y, alvo: A, adaptador });
      return {
        id,
        escopo: porX.escopo,
        [`por ${X.name}`]: porX.ativo ? "BLOQUEADO" : "livre",
        [`por ${Y.name}`]: porY.ativo ? "BLOQUEADO" : "livre",
        esperado: porX.escopo === "global"
          ? "os dois bloqueados"
          : `só ${X.name} bloqueado`,
      };
    });
    console.table(linhas);
    return linhas;
  };

  T.painel = (nome) => {
    const a = ator(nome);
    return a ? api().open(a) : null;
  };

  // --- escrita --------------------------------------------------------------

  T.aplicar = async (id, origemNome, alvoNome) => {
    const origem = ator(origemNome);
    const alvo = ator(alvoNome) ?? origem;
    const r = await api().cooldowns.aplicar(id, {
      origem, alvo, adaptador: api().adapter, inicioEm: api().time.now(),
    });
    console.log(`[TA4] ${id}: aplicado (origem ${origem?.name}, alvo ${alvo?.name})`, r);
    return r;
  };

  T.limpar = async (id, origemNome, alvoNome) => {
    const origem = ator(origemNome);
    const alvo = ator(alvoNome) ?? origem;
    const r = await api().cooldowns.limpar(id, { origem, alvo, adaptador: api().adapter });
    console.log(`[TA4] ${id}: removido`, r);
    return r;
  };

  T.shield = async (nome) => {
    const a = ator(nome);
    const r = await api().adapter.triggerShieldBlock(a, { manual: true });
    console.log("[TA4] shield block manual:", r ?? "nada a fazer (sem cantrip ativo)");
    return r;
  };

  T.avancar = async (segundos = 600) => {
    await game.time.advance(segundos);
    console.log(`[TA4] relógio adiantado ${segundos}s → ${api().time.format()}`);
  };

  // --- roteiro completo -----------------------------------------------------

  T.roteiro = async (curandeiroA, curandeiroB, pacienteNome) => {
    const X = ator(curandeiroA), Y = ator(curandeiroB), A = ator(pacienteNome);
    if (!X || !Y || !A) return console.warn("[TA4] preciso de três nomes de token na cena.");

    console.log(`%c=== 1. Tratar Ferimentos: imunidade GLOBAL ===`, "font-weight:bold;color:#e08a2e");
    await T.limpar("treat-wounds-immunity", X.name, A.name);
    await T.aplicar("treat-wounds-immunity", X.name, A.name);
    const g = T.escopo(X.name, Y.name, A.name).find((l) => l.id === "treat-wounds-immunity");
    const okGlobal = g[`por ${X.name}`] === "BLOQUEADO" && g[`por ${Y.name}`] === "BLOQUEADO";
    console.log(okGlobal
      ? "%cOK — os dois curandeiros estão bloqueados, como manda a regra."
      : "%cFALHA — a imunidade global não bloqueou o segundo curandeiro.",
      `color:${okGlobal ? "#4f9d69" : "#a33a3a"};font-weight:bold`);

    console.log(`%c=== 2. Medicina de Batalha: imunidade POR CURANDEIRO ===`, "font-weight:bold;color:#e08a2e");
    await T.limpar("battle-medicine-immunity", X.name, A.name);
    await T.aplicar("battle-medicine-immunity", X.name, A.name);
    const p = T.escopo(X.name, Y.name, A.name).find((l) => l.id === "battle-medicine-immunity");
    const okPorOrigem = p[`por ${X.name}`] === "BLOQUEADO" && p[`por ${Y.name}`] === "livre";
    console.log(okPorOrigem
      ? "%cOK — só o curandeiro que usou está bloqueado."
      : "%cFALHA — o escopo per-origin não separou os curandeiros.",
      `color:${okPorOrigem ? "#4f9d69" : "#a33a3a"};font-weight:bold`);

    console.log(`%c=== 3. o tempo consome de verdade ===`, "font-weight:bold;color:#e08a2e");
    console.log("Adiante 1 hora no calendário e rode TA4.estado(\"" + A.name + "\", \"" + X.name + "\")." +
                " A imunidade do Tratar Ferimentos tem de sumir.");
    console.log("Repita com um ENCONTRO ABERTO: é o caso do A17, que a FASE 2 corrigiu.");

    return { okGlobal, okPorOrigem };
  };

  globalThis.TA4 = T;
  console.log("%c[TA4] pronto. Rode:  TA4.ajuda()", "color:#b07de8;font-size:14px;font-weight:bold");
})();
