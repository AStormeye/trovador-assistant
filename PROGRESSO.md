# PROGRESSO — Trovador Assistant

Atualize este arquivo ao fim de **toda** sessão. É o primeiro arquivo que o
próximo agente lê.

## Estado das fases

| Fase | Título | Status | Data | Agente |
|---|---|---|---|---|
| — | Spec e pacote de trabalho | **concluída** | 2026-09-18 | Claude (sessão Will) |
| 0 | Diagnóstico do ambiente e da ponte de tempo | **concluída** | 2026-09-18 | Claude |
| 1 | Scaffold (módulo carrega) | **código pronto, aguardando instalação** | 2026-09-18 | Claude |
| 2 | TimeService + Diagnostics | pendente | | |
| 3 | TargetResolver (pedido 1) | pendente | | |
| 4 | CooldownRegistry (pedidos 3 e 4) | pendente | | |
| 5 | ActionCatalog + ResolutionEngine + AssistDialog (pedido 2) | pendente | | |
| 6 | PendingQueue + PendingPanel (pedido 6) | pendente | | |
| 7 | Ampliação do catálogo | pendente | | |
| 8 | Testes, polimento, empacotamento | pendente | | |

## Achados / pendências

- **FASE 0 — coleta feita (2026-09-18), em `research/04_ambiente.md`.**
  Versões confirmadas (Foundry 14.367 / PF2e 8.5.0 → alvo **v14**, G1 não
  disparado). Settings ok. **Calendário escreve em `core.time`** → shim
  descartado. Falta só a rodada 0b.
- **Achado A17 — CONFIRMADO. É a causa do pedido 5.** Com encontro ativo e
  iniciado, o PF2e pula o `effectTracker.refresh()` no `updateWorldTime`; avanços
  de 600s e 3600s não removeram o efeito, só a passagem de turno removeu. A
  correção (chamar o refresh do sistema, com guarda de `roundTime`) está
  especificada na FASE 2 e em `research/04_ambiente.md`.
- **Reportar upstream:** vale abrir issue no repo do PF2e sobre esse
  comportamento. Decisão do Will.
- **Achado A16 — o calendário nativo é gregoriano.** Formatar data SEMPRE pelo
  EionDayNight.
- **Fora de escopo, mas reportado ao Will:** o `trovador-shapeshift` está com o
  socketlib quebrado — falta `"socket": true` no `module.json`. O Assistant
  Module não pode repetir isso (FASE 1).

- **spec-kit (GitHub) avaliado e NÃO adotado (2026-09-18).** Sugerido por um
  colaborador. A substância dele já existe neste pacote (`00_CONTEXTO` ≈
  constitution, `01_ARQUITETURA` ≈ spec+plan, `research/` ≈ research,
  `workflow/FASE_N` ≈ tasks, `PROGRESSO` ≈ estado), e o que ele acrescentaria de
  novo — os slash commands `/speckit.*` — instala em `.claude/commands/` para o
  agente da máquina, que não é onde este trabalho acontece. Custo de migração
  alto, ganho baixo. **Dois gates dele foram incorporados** em
  `02_WORKFLOW_AGENTES.md` §4: análise de consistência e checklist de requisitos.
  Reavaliar se o projeto passar a ser desenvolvido por agentes locais num repo.

## Bloqueios / decisões pendentes (aguardando o Will)

- **P4 — Instalar a 0.1.0 no servidor e confirmar o critério de aceite.** O
  código da FASE 1 está escrito e empacotado em `trovador-assistant.zip`; falta o
  passo que só o Will pode dar (SFTP + SSH, `INSTALL.md`). A FASE 1 só fecha com
  o console limpo.

- ~~**P1 — Nome do módulo.**~~ **RESOLVIDO (2026-09-18):** pacote
  "Trovador - Assistant Module", module id `trovador-assistant`, título
  "Trovador Assistant". Congelado (D5).
- ~~**P2 — Recorte do catálogo do MVP (G3).**~~ **RESOLVIDO (2026-09-18):** a v1
  leva **seis** entradas, escolhidas por *variedade de forma*, não por cobertura —
  cada uma exercita uma parte diferente do `ActionSpec`:

  | Entrada | O que ela prova no formato |
  |---|---|
  | Treat Wounds | rolagem com DC escolhido, multi-alvo (Ward Medic), imunidade **global**, atividade de 10 min |
  | Battle Medicine | o contraste **per-origin**, modo de combate (1 ação), `override` por feat do alvo |
  | Refocus | atividade de 10 min **sem alvo e sem rolagem**, repetível até o teto do pool |
  | Shield / Shield Block | cooldown disparado por **reação**, e a recarga de 10 min |
  | Heroism | alcance **toque** (= reach desarmado), buff de 10 min, **sem** imunidade |
  | Soothe | alcance **30 ft**, alvo **willing**, cura + buff, **sem** imunidade |

  As duas últimas existem para provar o caso negativo: o motor **não** pode
  inventar cooldown onde a regra não tem. O restante (Lay on Hands, Bless com
  aura/emanação, Demoralize, Treat Poison por evento, atividades de exploração)
  fica na FASE 7.
- ~~**P3 — Escopo das imunidades de cura.**~~ **RESOLVIDO (2026-09-18):** o Will
  confirmou **regra padrão**. Treat Wounds = imunidade **global** de 1 hora (10 min
  e per-curandeiro só com Continual Recovery); Battle Medicine = imunidade
  **por curandeiro** de 1 dia (1 hora se o paciente tem Godless Healing). Sem
  variante de mesa. Ver A3 e `research/02_regras_pf2e.md` §1–2.
