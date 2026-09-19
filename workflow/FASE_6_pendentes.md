# FASE 6 — PendingQueue + PendingPanel (pedido 6)

## Antes de começar
`01_ARQUITETURA.md` §7 · `research/01_tempo_calendario.md` §3–4 ·
handoff das FASES 2 e 5.

## Objetivo
O jogador declara Refocus/Treat Wounds; nada acontece até o Will adiantar
10 minutos no calendário; aí resolve sozinho. E se o Will voltar o relógio,
desfaz.

## Tarefas
1. `core/PendingQueue.js` — world setting `pendingActivities` com o registro de
   §7 (timestamps **absolutos**). Operações: `declare`, `reconcile(worldTime)`,
   `cancel`, `resolveNow`, `interrupt`.
2. `reconcile` **idempotente**: resolve o que venceu, desfaz o que "desvenceu"
   (relógio para trás). Efeitos irreversíveis (card de chat, consumo) só com
   `dt > 0` + marca d'água `lastProcessedTime`.
3. Ligar ao `TimeService.onChange` da FASE 2. Um cliente só (D7).
4. Aplicar, na **declaração**, os cooldowns com `anchor: "activity-start"` (A4).
5. `apps/PendingPanel.js` — painel do GM: o que está pendente, de quem, quanto
   falta em tempo de jogo, e botões *Resolver agora* / *Cancelar* /
   **_Avançar o relógio até a conclusão_**.
6. Interrupção: entrar em combate (`combatStart`), ator ficar Dying, ou
   cancelamento manual. Setting `combatInterruptsPending` (padrão on).
7. Sobreposição permitida (Refocus junto de outra atividade): avisar, não bloquear.
8. Entradas de exploração no catálogo: Refocus, Repair, Identify Magic,
   Take a Breather, Affix a Talisman, Learn a Spell (1 h por rank).

## Como testar
Declarar Refocus + Treat Wounds ao mesmo tempo; avançar 5 min → nada; avançar
mais 5 → os dois resolvem; voltar o relógio 10 min → os dois voltam a pendente
sem duplicar cura. Iniciar combate com uma pendência → interrompe com aviso.

## HANDOFF — FASE 6
```
- Data / agente:
- Status final:
- O que foi feito:
- O que ficou pendente:
- Decisões tomadas (e por quê):
- Próximo agente deve saber:
```
