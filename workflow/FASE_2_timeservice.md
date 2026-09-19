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

## Análise de consistência (§4.1) — feita em 2026-09-18, antes de codar

| achado | tipo | resolução |
|---|---|---|
| `sweepExpiredCooldowns` ainda viva na FASE 4 | resíduo | removida; a FASE 4 agora aponta para `refreshEffectsDuringCombat` |
| `formatWorldTime` com EionDayNight dentro do `PF2eAdapter` | erro de camada | calendário não é assunto de sistema → cascata movida para `core/calendars.js`; o método ficou como ponto de extensão |
| `calendarShim` citado em 5 arquivos | esperado | todos em contexto de "descartado"; nenhum manda implementar |

## Checklist de requisitos (§4.2)

- [x] "as durações são consumidas" virou critério verificável: efeito de 1 h
      some ao adiantar 1 h **com encontro aberto**, e efeito de 1 rodada expira
      no turno certo, nem antes nem depois.
- [x] O critério cobre o caso de falha: com a setting desligada, o
      comportamento antigo volta — é testável dos dois lados.
- [x] Alguém consegue julgar sem abrir o código: o autoteste imprime o veredito.
- [x] Caso-limite conhecido e coberto: `|dt| <= roundTime` protege a fronteira
      de turno, onde a expiração depende da iniciativa.
- [ ] Caso-limite conhecido e **não** coberto: relógio andando para trás durante
      um encontro. O `refresh` do sistema é idempotente e recalcula pelo
      `worldTime` absoluto, então deve se comportar — mas não foi testado.
      Entra no roteiro da FASE 8.

## HANDOFF — FASE 2
```
- Data / agente: 2026-09-18 / Claude (sessão com o Will)
- Status final: CÓDIGO PRONTO — aguardando instalação da 0.2.0 e verificação

- O que foi feito:
  core/TimeService.js   now, units (do calendário, nunca 3600 fixo), minutos/horas,
                        advance (GM direto, jogador via socket), format,
                        formatDuration, subscribe, inspect, init.
                        UM Hooks.on("updateWorldTime"), com gate de GM eleito,
                        guarda anti-recursão e marca de retrocesso.
  core/SocketBridge.js  socketlib com UM despachante ("dispatch") sobre um mapa
                        local de handlers, para as fases seguintes registrarem a
                        qualquer momento. Atalho: se EU sou o GM eleito, executa
                        local em vez de mandar pelo socket para mim mesmo.
                        Degrada com mensagem clara sem socketlib e sem GM.
  core/calendars.js     cascata EionDayNight -> Seasons & Stars -> Simple Calendar
                        -> nativo. O nativo é o ULTIMO (A16).
  core/Diagnostics.js   4 secoes, veredito por linha, versao texto copiavel.
  apps/DiagnosticsApp.js  DialogV2 + casca DiagnosticsMenu para o registerMenu.
  settings.js           registerMenu do autoteste, nao restrito (jogador tambem ve).
  PF2eAdapter           onWorldTimeChange agora É chamado; formatWorldTime removido.
  main.js               socketlib.ready no escopo do módulo; TimeService.init no
                        ready (depois que game.pf2e e o calendário existem).
  i18n                  64 chaves, paridade pt-BR/en verificada.
  versao 0.2.0, CHANGELOG, zip regerado.

- O que ficou pendente:
  Instalar a 0.2.0 e rodar o autoteste em três cenários: fora de combate, com
  encontro aberto, e com o calendário do Eion avançando. Mais o teste que fecha
  o pedido 5: encontro aberto + efeito de 1 h + adiantar 1 h -> o efeito some.

- Decisões tomadas (e por quê):
  * A correção de A17 chama o effectTracker DO SISTEMA em vez de deletar efeitos
    na mão: herda removeExpiredEffects, primaryUpdater e o desempate por
    iniciativa, e vale para TODOS os efeitos, não só os do módulo.
  * Guarda |dt| <= CONFIG.time.roundTime. Sem ela o módulo passaria a expirar
    efeitos uma rodada cedo. Não remova "para simplificar".
  * O listener é UM só, no núcleo, e chama o adaptador primeiro. Cada fase que
    precisar de tempo usa TimeService.subscribe, não um Hooks.on próprio.
  * TimeService.units() lê do calendário. Nada de 3600: o calendário de Eion tem
    8 meses e semana de 10 dias, e um dia outro mundo terá 20 h.
  * Estado absoluto, nunca delta acumulado (R6).

- Próximo agente deve saber:
  * SocketBridge.register(nome, fn) pode ser chamado a qualquer momento — não
    precisa esperar socketlib.ready.
  * Assinantes de tempo recebem { worldTime, dt, avancando, retrocedendo,
    options } e rodam SÓ no GM eleito. Efeito irreversível (chat, consumo de
    recurso) só deve agir com `avancando`.
  * O autoteste é o lugar certo para acrescentar checagem nova de ambiente —
    é ele que o Will vai rodar quando algo parecer errado em mesa.
```
