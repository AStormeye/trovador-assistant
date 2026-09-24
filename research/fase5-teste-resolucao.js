/* ============================================================================
 * Trovador Assistant 0.5.0 — resolver, bloquear e agrupar imunidades
 * ----------------------------------------------------------------------------
 * COLE NO CONSOLE (F12) e rode:   TA5.ajuda()
 *
 * Responde aos quatro retornos do Will sobre a 0.4.0:
 *   1. imunidade não impedia o Escudo   → TA5.bloqueio()
 *   2. botão da ficha                   → visual, não tem teste de console
 *   3. painel não resolvia              → TA5.probe() e o botão Resolver
 *   4. imunidade sem dizer de quem      → TA5.grupo()
 *
 * O MAIS IMPORTANTE É O TA5.probe(). Eu não consigo ler o pf2e.mjs da sua
 * instalação daqui, então o motor de resolução tenta uma CASCATA de caminhos e
 * usa o primeiro que existir. O probe imprime, por ação, quais existem aí de
 * fato — com esse resultado eu paro de adivinhar.
 * ==========================================================================*/
(() => {
  const api = () => game.modules.get("trovador-assistant")?.api;
  const T = {};

  const ator = (nome) => {
    if (!nome) return canvas.tokens.controlled[0]?.actor ?? game.user?.character ?? null;
    const tk = canvas.tokens.placeables.find((t) =>
      t.name.toLowerCase().includes(String(nome).toLowerCase()));
    if (!tk) { console.warn(`[TA5] não achei token "${nome}".`); return null; }
    return tk.actor;
  };

  T.ajuda = () => console.log(`%c[TA5] 0.5.0

  TA5.probe("Nome")      — quais vias existem AQUI. ATENÇÃO: o resultado depende
                           do ator, porque a via "item" pergunta pela ficha dele.
                           Rode com o curandeiro selecionado, não com o paciente.
  TA5.grupo("Paciente")  — a imunidade agrupada, curandeiro por curandeiro
  TA5.bloqueio("Nome")   — o Escudo está bloqueado agora? (só leitura)
  TA5.shield("Nome")     — ESCREVE: dispara o Shield Block manual
  TA5.recarga("Nome")    — ESCREVE: aplica a recarga do Escudo sem bloquear
  TA5.painel("Nome")     — abre o painel

  ROTEIRO do bloqueio (pedido 1), à mão:
   1. TA5.recarga()          → a recarga de 10 min passa a valer
   2. lance o Escudo na ficha → tem de ser RECUSADO, com aviso
   3. TA5.avancar(600)       → a recarga some
   4. lance de novo           → tem de funcionar`, "color:#b07de8;font-size:13px");

  T.probe = (nome) => api().probe(ator(nome));

  T.grupo = (nome) => {
    const alvo = ator(nome);
    const adaptador = api()?.adapter;
    const reg = api()?.cooldowns;
    const linhas = [];
    for (const id of reg.ids) {
      const def = reg.efetiva(id, { origem: alvo, alvo, adaptador });
      for (const e of adaptador.cooldownEntries(alvo, def) ?? []) {
        linhas.push({
          imunidade: id,
          curandeiro: e.nome,
          termina: api().time.format(e.endsAt),
          falta: api().time.formatDuration(Math.max(0, e.endsAt - api().time.now())),
        });
      }
    }
    console.log(`%cimunidades agrupadas sobre ${alvo?.name}`, "font-weight:bold");
    linhas.length ? console.table(linhas) : console.log("nenhuma.");
    console.log("No painel de efeitos, o botão DIREITO no ícone abre a janela de remoção por curandeiro.");
    return linhas;
  };

  T.bloqueio = (nome) => {
    const a = ator(nome);
    const adaptador = api()?.adapter;
    const linhas = api().catalog.ativas.map((spec) => {
      const impedido = (spec.cooldowns ?? []).map((id) =>
        api().cooldowns.consultar(id, { origem: a, alvo: a, adaptador }))
        .find((c) => c.ativo);
      return {
        acao: spec.id,
        bloqueado: impedido ? "SIM" : "não",
        motivo: impedido?.detalhe ?? "—",
      };
    });
    console.table(linhas);
    return linhas;
  };

  T.shield = async (nome) => {
    const r = await api().adapter.triggerShieldBlock(ator(nome), { manual: true });
    console.log("[TA5] shield block:", r ?? "nada a fazer (sem cantrip ativo)");
    return r;
  };

  T.recarga = async (nome) => {
    const a = ator(nome);
    const r = await api().cooldowns.aplicar("shield-cooldown", {
      origem: a, alvo: a, adaptador: api().adapter, inicioEm: api().time.now(),
    });
    console.log(`[TA5] recarga do Escudo aplicada em ${a?.name}. Agora tente lançar o Escudo na ficha.`, r);
    return r;
  };

  T.avancar = async (s = 600) => {
    await game.time.advance(s);
    console.log(`[TA5] relógio → ${api().time.format()}`);
  };

  T.painel = (nome) => api().open(ator(nome));

  globalThis.TA5 = T;
  console.log("%c[TA5] pronto. Rode:  TA5.ajuda()   — e me mande o TA5.probe()",
              "color:#b07de8;font-size:14px;font-weight:bold");
})();
