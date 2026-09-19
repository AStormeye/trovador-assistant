# 01 — Tempo e calendário (Foundry v13/v14, set/2026)

## 1. API nativa — a base recomendada

`game.time` (`foundry.helpers.GameTime`):

| Membro | Descrição |
|---|---|
| `worldTime` | segundos desde a época 0 — **a fonte de verdade** |
| `calendar` | `CalendarData` do calendário in-world |
| `earthCalendar` | gregoriano real |
| `components` | atalho para `calendar.timeToComponents(worldTime)` |

```js
game.time.advance(delta | TimeComponents, options)  // aceita NEGATIVO
game.time.set(time, options)
```

`advance()`/`set()` gravam na world setting `core.time` → **só GM**. Jogadores
recebem erro de permissão; roteie pelo GM via socketlib.

`CalendarData`: `timeToComponents`, `componentsToTime`, `add(start, delta)`,
`difference`, `format`, `isLeapYear`. **v14:** `CalendarData#onUpdateWorldTime()`
é aguardado **antes** do dispatch dos hooks `updateWorldTime`.

**Unidades — nunca hard-code 3600:**
```js
const { secondsPerMinute, minutesPerHour, hoursPerDay } = game.time.calendar.days;
const secondsPerHour = minutesPerHour * secondsPerMinute;
```
Calendários fantásticos podem ter 20h/dia, 100min/h. O calendário de Eion tem 8
meses, 360 dias, semana de 10 dias.

**Hook:** `updateWorldTime(worldTime, dt, options, userId)` — `dt` pode ser
negativo; `options` vem do cliente que pediu o avanço; roda em **todos** os
clientes (é o `updateSetting` de `core.time` propagado). Dispara também em
mudança de rodada via `CONFIG.time.roundTime`.

## 2. Panorama dos módulos de calendário

| Módulo | Estado (set/2026) | Escreve em `game.time.worldTime`? |
|---|---|---|
| **Simple Calendar** | **morto** — v2.4.18 de maio/2024, sem v13/v14; issue #669 sem resposta | sim (quando funcionava) |
| **Seasons & Stars** | ativo, v0.26.0 dez/2025, verified 13 | sim — é só camada de tradução sobre `worldTime` |
| **Phil's Day&Night Cycle** | ativo, v5.2.0, verified 14 | sim |
| **Times Up** | **sem versão v14** (autor declarou) | — |
| **About Time** | ativo, v14.0.1 | fila de callbacks sobre `worldTime` |

**Consequência para o módulo:** como todos escrevem em `core.time`, **ouvir só
`updateWorldTime` cobre os três**. Detecção específica só é necessária para
*formatação* de data in-world.

### Fork do Will (EionDayNight)
Fork do `phils-day-night-cycle` (mesmo id de módulo), com Timeline Profiles e
sistema de N luas, API `window.EionDayNight`. O PDNC original expõe
`window.PhilsDayNightCycle` e usa este padrão de tratamento de delta — que é
exatamente o que queremos copiar:

```js
Hooks.on("updateWorldTime", (worldTime, dt) => {
  this.updateClock();
  if (game.user.isGM) LightingSystem.update(game.time.worldTime);   // idempotente: sempre
  if (game.user.isGM && dt > 0) { this.checkCalendarNotifications(); } // evento: só avanço
});
```

O PDNC usa **flags de usuário** como canal para jogadores pedirem avanço de tempo
ao GM ("Sockets failed, so we use User Flags"). No Trovador Assistant, use
**socketlib** (D7).

⚠️ **A verificar na FASE 0:** se o fork do Will mantém o avanço escrevendo em
`core.time` ou se os Timeline Profiles criaram um relógio paralelo. Se for
paralelo, é essa a causa do pedido 5 do Will e a correção é o shim de §6.1 da
arquitetura.

## 3. Padrão recomendado (e por quê)

```js
// Persistir SEMPRE timestamps absolutos:
{ startedAt: game.time.worldTime, endsAt: game.time.worldTime + duracao }

// Um único listener, idempotente, num único cliente:
Hooks.on("updateWorldTime", async (worldTime, dt, options) => {
  if (game.users.activeGM !== game.user) return;         // um só cliente
  if (options?.["trovador-assistant"]?.internal) return;    // anti-recursão
  for (const a of atividades()) {
    const concluida = worldTime >= a.endsAt;
    if (concluida && !a.resolved)      await resolver(a);   // avanço
    else if (!concluida && a.resolved) await desfazer(a);   // retrocesso
  }
});
```

Por quê:
1. `game.users.activeGM?.isSelf` é o idioma do núcleo para "só um cliente age";
   `game.user.isGM` é verdadeiro em vários clientes → escritas duplicadas.
2. **Deltas negativos acontecem** (correção do GM, undo de rodada). Só
   `if (dt > 0)` dessincroniza.
3. **Não acumule `dt`** — cliente que reconecta perde hooks; `worldTime` absoluto não.
4. Efeitos irreversíveis (chat, consumo de recurso) → só com `dt > 0` + marca
   d'água `lastProcessedTime`.

## 4. Como o próprio PF2e faz (padrão A, o melhor)

`src/scripts/hooks/update-world-time.ts`:
```js
Hooks.on("updateWorldTime", async (_total, diff) => {
  if (!game.combat?.started) game.pf2e.effectTracker.refresh({ resetItemData: true });
  ...
});
```
`refresh()` **nunca olha `diff`** — recomputa `isExpired` a partir do `worldTime`
atual. Por isso funciona igual para frente e para trás. É o padrão a copiar.

## 5. Outros padrões observados

- **About Time** — fila de callbacks persistida (`doIn`, `doAt`, `doEvery`,
  `clearTimeout(id)`). Útil quando você quer "execute X quando o relógio chegar
  em T". Precisa de tratamento explícito de retrocesso.
- **Rest Recovery 5e** — exemplo canônico de módulo moderno que abandonou o
  Simple Calendar e deriva durações de `game.time.calendar.days`.
- **Ecossistema PF2e** — o idioma é *"crie um Effect com duração e deixe o
  sistema expirar"*, não *"mantenha sua própria fila"*. Siga isso (D4/R5).

## Fontes
https://foundryvtt.com/api/classes/foundry.helpers.GameTime.html ·
https://foundryvtt.com/api/classes/foundry.data.CalendarData.html ·
https://foundryvtt.com/api/functions/hookEvents.updateWorldTime.html ·
https://foundryvtt.wiki/en/development/api/time ·
https://github.com/rayners/fvtt-seasons-and-stars ·
https://github.com/PhilsModules/phils-day-night-cycle ·
https://github.com/vigoren/foundryvtt-simple-calendar/issues/669 ·
https://github.com/roth-michael/FoundryVTT-RestRecovery ·
https://foundryvtt.com/releases/14.352
