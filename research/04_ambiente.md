# 04 — Ambiente do Will (FASE 0, coleta de 2026-09-18)

Mundo `eion`, coletado com `research/fase0-diagnostico.js`.

## 1. Versões — **G1 não disparado**

| item | valor | veredito |
|---|---|---|
| Foundry | **14.367** | ✅ |
| Geração | **14** | ✅ |
| Sistema | **pf2e 8.5.0** | ✅ bate com a pesquisa (PF2e 8.x = Foundry v14) |

→ **`module.json`: `compatibility: { minimum: "14", verified: "14" }`.** Não mirar
v13. O Shapeshift usa `min 13`; este módulo **não** deve copiar isso.

## 2. Settings — todas corretas

| item | valor |
|---|---|
| `pf2e.automation.removeExpiredEffects` | **true** ✅ |
| `pf2e.automation.iwr` | **true** ✅ |
| `CONFIG.time.roundTime` | **6** ✅ |
| `pf2e.automation.flanking` | true |
| `pf2e.automation.reachEnforcement` | é um **Set**, não booleano — tratar como conjunto de opções |

## 3. Calendário — **achado importante**

| item | valor |
|---|---|
| `game.time.calendar.name` | **"Simplified Gregorian"** |
| `daysPerYear` | 365 |
| `hoursPerDay` / `minutesPerHour` / `secondsPerMinute` | 24 / 60 / 60 |
| `calendar.format()` | `0118-06-12 21:25:36` |

**O calendário nativo NÃO é o de Eion.** O fork EionDayNight mantém o calendário
de Eion (8 meses, 360 dias, semana de 10) por conta própria e usa o `worldTime`
apenas como contador de segundos. Duas consequências para o `TimeService`:

1. **Unidades:** `game.time.calendar.days` dá 60/60/24 — servem, porque o fork
   usa segundos convencionais. Continuar lendo de lá (nunca 3600 fixo), mas
   **não** assumir que os dias/meses do calendário nativo significam algo.
2. **Formatação:** a cascata de `01_ARQUITETURA.md` §6 tem de priorizar
   `window.EionDayNight` **sempre**. Cair em `game.time.calendar.format()`
   mostraria `0118-06-12` em vez da data de Eion — pior que não mostrar nada.
   Corrigir: o fallback nativo vira "só se nenhum calendário estiver ativo".

Ambos `window.EionDayNight` e `window.PhilsDayNightCycle` estão presentes
(`phils-day-night-cycle@5.2.0-eion.1`). Seasons & Stars e Simple Calendar: ausentes.

## 4. A ponte de tempo — **o pedido 5 já funciona**

| teste | resultado |
|---|---|
| **A** — `game.time.advance(600)` | 3737741136 → 3737741736, delta **600** ✅ |
| **B** — avançar 1 hora **pelo calendário do Will** | 3737741154 → 3737744754, delta **3600** ✅ |
| **D** — rodada de combate | 3737741142 → …148 → …154, **+6s por rodada** ✅ |
| **C** — efeito de 1 h com `game.time.advance(3600)` | criado, e **removido** pelo `EffectTracker` ✅ |

**Veredito: o calendário do Will ESCREVE em `core.time`. O shim de calendário
(setting `calendarShim`) NÃO entra no escopo.** Riscar da FASE 2.

## 5. O problema que sobrou — Treat Wounds não expira "com o passar das horas"

O Will relatou: *"o Treat Wounds não encerra com o passar das horas"*. Mas o
teste C **removeu** o efeito. Ou seja: o efeito expira quando o tempo avança por
`game.time.advance()` e **não** expira em alguma outra condição de mesa.

Hipóteses, em ordem de probabilidade:

- **H1 — combate ativo.** O PF2e só atualiza o tracker fora de combate:
  ```js
  Hooks.on("updateWorldTime", async (_total, diff) => {
    if (!game.combat?.started) game.pf2e.effectTracker.refresh({ resetItemData: true });
  ```
  Com **qualquer encontro iniciado**, avançar o relógio **não** expira nada. Em
  combate quem atualiza é a mudança de turno — e se o GM avança 1 hora no
  calendário durante um combate parado, o efeito fica. Isso é uma lacuna real do
  sistema e **o módulo deve cobrir** com a varredura de segurança.
- **H2 — o hook não dispara pelo caminho do fork.** Se o EionDayNight grava com
  `game.settings.set("core","time", …)` em vez de `game.time.advance()`, o
  `worldTime` muda (o teste B prova) mas convém confirmar que
  `updateWorldTime` é emitido com `dt` correto.
- **H3 — efeito marcado `expired` mas não deletado.** Improvável:
  `removeExpiredEffects` está **true**.
- **H4 — `start.value` incoerente.** Efeito arrastado à mão ou criado antes de um
  salto de relógio para trás.

### Rodada 0b (2026-09-18) — resultados

| teste | resultado | hipótese |
|---|---|---|
| 1 — fora de combate, `advance(3600)` | efeito **REMOVIDO** ✅ | caminho limpo funciona |
| 2 — com combate iniciado | **INVÁLIDO** — o combate não chegou a iniciar (`combate iniciado: false`); o `EncounterTracker` estourou `Cannot use 'in' operator to search for 'turn' in undefined` e os encontros aparecem **"sem cena"** | **H1 continua aberta** |
| 3 — avanço de 1 h pelo calendário do Eion | hook disparou 1×, `dt=3600`, efeito **REMOVIDO** ✅ | **H2 descartada** |
| 4 — efeitos vencidos pendurados nos atores | nenhum ✅ | **H3 e H4 descartadas** |
| 5 — `token.distanceTo` | **`function`** ✅, reach desarmado 5 | falso negativo anterior corrigido |

### H1 — **CONFIRMADA** (reteste manual, 2026-09-18)

O teste programático do script era inválido (o `Combat.create()` não amarrou o
encontro a uma cena e `game.combat?.started` ficou `false`). Com um combate
iniciado **pela interface**, o hook instrumentado registrou:

```
[TA0B] updateWorldTime → dt=600  combate_iniciado=true   (×4)
[TA0B] updateWorldTime → dt=3600 combate_iniciado=true   (×4)
```

…e o `Effect: Treat Wounds Immunity` **permaneceu no ator**. Só saiu ao passar
o turno (`dt=6 combate_iniciado=true`, que aciona
`EncounterPF2e#_onUpdate` → `effectTracker.refresh()`).

Palavras do Will: *"Passar o tempo no relógio, com o combate aberto, não remove
o efeito de imunidade, apenas passando o turno."*

**Causa raiz, no código do sistema** (`src/scripts/hooks/update-world-time.ts`):

```js
Hooks.on("updateWorldTime", async (_total, diff) => {
  if (!game.combat?.started) game.pf2e.effectTracker.refresh({ resetItemData: true });
  ...
});
```

O hook dispara, mas o `refresh` é pulado enquanto há encontro **ativo e
iniciado**. Em combate, quem expira efeitos é exclusivamente a mudança de turno.
Avançar o relógio durante um combate — que é justamente o que o Will faz ao
resolver Treat Wounds entre rodadas — não expira nada.

Nuance descoberta de passagem: **`game.combat` devolve só o encontro ATIVO**. Um
encontro `iniciado=true, ativo=false` (o mundo tem um) **não** dispara o
bloqueio. A janela do bug é a de um combate ativo e iniciado.

### A correção do módulo

Mais limpa que a varredura que eu tinha proposto: **chamar o próprio
`effectTracker.refresh()` do sistema** quando o sistema se recusa a chamá-lo.

```js
Hooks.on("updateWorldTime", async (worldTime, dt) => {
  if (game.users.activeGM !== game.user) return;
  if (!game.combat?.started) return;                  // o sistema já cuidou
  if (Math.abs(dt) <= CONFIG.time.roundTime) return;  // avanço normal de rodada: não interferir
  await game.pf2e.effectTracker.refresh({ resetItemData: true });
});
```

Três razões para essa forma:

1. **Usa a máquina do sistema**, então respeita `removeExpiredEffects`,
   `primaryUpdater` e o desempate por iniciativa — nada de deletar itens na mão.
2. **Conserta todos os efeitos**, não só os do módulo. O bug atinge qualquer
   duração em minutos/horas.
3. **A guarda `|dt| <= roundTime` é o que torna isso seguro.** O PF2e pula o
   refresh em combate de propósito: em `calculateRemainingDuration`, quando
   `remaining === 0` a expiração depende da iniciativa do combatente do turno.
   Um avanço de rodada (`dt` exatamente 6) cai nessa fronteira e **não** deve ser
   tocado. Saltos de minutos ou horas estão muito além da fronteira e são seguros.

Vale também **reportar ao repositório do PF2e** — é um comportamento defensável
para rodadas, mas indefensável para um GM que adianta 1 hora no meio de um
encontro.

### Medição de distância — cuidado com a cena de teste

Os quatro membros da party deram **5 ft** cada um, e **5 ft também com
`reach: 10`** — o que está correto (a redução do reach 10 só vale com mais de uma
diagonal), mas significa que estavam todos adjacentes. **A FASE 3 precisa de uma
cena de teste montada de propósito**: um alvo adjacente, um a 4 diagonais (deve
dar 30 ft), um a 2 diagonais com reach 10 (deve entrar), um atrás de parede.

## 6. Party e alvos

| item | valor |
|---|---|
| `game.actors.party` | **Grupo Liga dos Lobos** ✅ |
| membros | And'ro Paaltrix, Bighorn Cerrydwen, Lúmen, Mykhael Puricordiz, Vlad Zoca |
| com token na cena | 4 dos 5 |
| grid | quadrado (`type 1`), **5 ft** por quadrado ✅ |
| `token.distanceTo` | **falso negativo** — não havia token selecionado, então o teste leu `undefined`. **Repetir com um token selecionado.** |

## 7. Ecossistema — sem conflito

Nenhum dos concorrentes previstos em §12 da arquitetura está instalado:
sem `pf2e-toolbelt`, sem `xdy-pf2e-workbench`, sem `pf2e-automations`, sem
`times-up`, sem `about-time`, sem `pf2e-exploration-effects`. **socketlib
presente** (v1.1.4) → D7 viável sem instalação nova.

Módulos que tocam território vizinho e merecem atenção na FASE 5:
`aoe-easy-resolve` (resolução de área por card de chat), `pf2e-macros`,
`pf2e-flatcheck-helper`, `pf2e-modifiers-matter`, `pf2e-sustain-reminder`,
`token-action-hud-pf2e` (é por onde os jogadores disparam ações — bom ponto de
integração), `arms-reach`.

## 8. Ruído encontrado (fora do escopo, mas registrado)

- `socketlib | Failed to register socket for module 'trovador-shapeshift'. Please
  set '"socket":true' in your manifest` — **bug no Trovador Shapeshift**: falta
  `"socket": true` no `module.json`. O roteamento por GM dele está quebrado.
  **O Assistant Module não pode repetir esse erro (FASE 1).**
- `pf2e-quick-creature-builder` quebra o hook `renderActorDirectoryPF2e`
  (`html.find is not a function` — código de v11 rodando em v14).
- `aoe-easy-resolve` e `monks-combat-marker` usam APIs depreciadas
  (`Scene#templates`, `loadTexture` global).
- 5 módulos marcados como não mantidos pelo próprio Foundry.
- Regras quebradas no ator `And'ro Paaltrix`: Channel Draconic Essence, Draconic
  Salvation e Draconic Resilience falham em resolver
  `flags.system.draconicBenefactor.tradition`.
