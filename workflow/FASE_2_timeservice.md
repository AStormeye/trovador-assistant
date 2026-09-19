# FASE 2 — TimeService + Diagnostics (pedido 5)

## Antes de começar
`01_ARQUITETURA.md` §6 · `research/01_tempo_calendario.md` · handoff da FASE 0.

## Objetivo
Uma fachada de tempo confiável e um autoteste que prova, na tela, que durações
estão sendo consumidas — sem construir motor de duração (D4/R5).

## Tarefas
1. `core/TimeService.js`: `now()`, `units()` (de `game.time.calendar.days`,
   **nunca 3600 hard-coded**), `advance(seconds, options)` (GM direto;
   jogador via socket), `format(worldTime)` com a cascata
   EionDayNight → S&S → SimpleCalendar → e só então `game.time.calendar.format`
   (**A16**: o calendário nativo deste mundo é "Simplified Gregorian" e mostraria
   `0118-06-12` em vez da data de Eion — o fallback nativo é último recurso),
   `onChange(handler)` idempotente com gate `game.users.activeGM === game.user`
   e guarda anti-recursão em `options["trovador-assistant"].internal`.
2. `core/Diagnostics.js` + botão nas settings, com a tabela de checagens de §6.1.
   Saída em janela, copiável, com veredito por linha (ok / atenção / falha).
3. **Shim de calendário: descartado** (A15 — o EionDayNight escreve em
   `core.time`). Não implemente `calendarShim`.
   **No lugar dele, a correção de A17 — confirmada em teste e é ela que fecha o
   pedido 5.** No mesmo listener:
   ```js
   if (!game.combat?.started) return;                  // o sistema já cuidou
   if (Math.abs(dt) <= CONFIG.time.roundTime) return;  // avanço de rodada: NÃO tocar
   await game.pf2e.effectTracker.refresh({ resetItemData: true });
   ```
   Setting `refreshEffectsDuringCombat`, padrão **on**. A guarda do `roundTime`
   não é opcional — sem ela o módulo passa a expirar efeitos uma rodada cedo na
   fronteira de turno. Mora em `adapters/pf2e/` (R3: `game.pf2e` é do sistema),
   exposta ao núcleo como um gancho do adaptador.
   **Como testar:** combate iniciado pela interface, efeito de 1 h no ator,
   avançar 1 hora pelo calendário → o efeito some. Depois: efeito de 1 rodada,
   passar uma rodada → expira no momento certo, nem antes nem depois.
4. `core/SocketBridge.js` com socketlib (**G2 já previsto em D7**): registrar o
   módulo, expor `executeAsGM` para as mutações; degradar com aviso claro se
   socketlib não estiver instalado.

## Como testar
Rodar o Diagnostics em três cenários: fora de combate, em combate, e com o
calendário do Will avançando 10 min. Todas as linhas verdes, ou falha explicada.

## O que NÃO fazer
Não tocar em efeitos, não criar fila. `PendingQueue` é a FASE 6.

## HANDOFF — FASE 2
```
- Data / agente:
- Status final:
- O que foi feito:
- O que ficou pendente:
- Decisões tomadas (e por quê):
- Próximo agente deve saber:
```
