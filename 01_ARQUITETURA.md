# 01 — Arquitetura Técnica

Leia `00_CONTEXTO.md` antes deste. Aqui está **como** o módulo é construído.

## 1. Visão em camadas

```
┌──────────────────────────────────────────────────────────────────────┐
│  UI (apps/)                                                           │
│  • AssistDialog      — pop-up de resolução (alvos, DC, rolagem)       │
│  • PendingPanel      — atividades suspensas aguardando o relógio      │
│  • CatalogConfigApp  — ligar/desligar entradas do catálogo            │
│  • Injeções: botão na ficha, Token HUD, botões no card de chat        │
└──────────────▲──────────────────────────────────┬────────────────────┘
               │ pede candidatos / envia resolução │ renderiza estado
┌──────────────┴──────────────────────────────────▼────────────────────┐
│  NÚCLEO AGNÓSTICO (core/)                                             │
│  • ActionCatalog     — carrega e valida as entradas declarativas (D6) │
│  • TargetResolver    — quem está no alcance, quem é elegível          │
│  • CooldownRegistry  — imunidades e "não pode de novo por X"          │
│  • ResolutionEngine  — orquestra: alvos → rolagem → efeitos → cooldown│
│  • TimeService       — relógio canônico, unidades, avanço, listeners  │
│  • PendingQueue      — atividades declaradas aguardando tempo passar  │
│  • SocketBridge      — roteia mutações para o GM eleito (D7)          │
│  • SystemAdapter     — INTERFACE que os adaptadores implementam       │
│  • Diagnostics       — autoteste da ponte de tempo (FASE 0 vira código)│
└──────────────▲───────────────────────────────────────────────────────┘
               │ eventos e consultas normalizados
┌──────────────┴───────────────────────────────────────────────────────┐
│  ADAPTADORES (adapters/)                                              │
│  • pf2e/  — distância, party, efeitos, imunidade, reações, hooks      │
│  • dnd5e/ — STUB (prova o contrato; não usado)                        │
└───────────────────────────────────────────────────────────────────────┘
```

**Princípio de ouro (R3):** o núcleo não conhece PF2e. Ele fala em
`ActionSpec`, `Candidate`, `Cooldown`, `PendingActivity`. Toda regra de sistema
mora no adaptador.

**Princípio do dado (D6):** o núcleo também não conhece *Treat Wounds*. Conhece
`ActionSpec`. Treat Wounds é uma linha de JSON.

---

## 2. O `ActionSpec` — o coração do módulo

Cada habilidade automatizada é um objeto declarativo. Este é o formato v1
(arquivos em `module/data/catalog/*.json`, um arquivo por família):

```jsonc
{
  "id": "treat-wounds",
  "label": "TROVADOR-ASSIST.Action.TreatWounds",
  "enabled": true,
  "match": {                       // como reconhecer que o jogador usou isso
    "system": "pf2e",
    "slugs": ["treat-wounds"],
    "uuids": [],
    "itemTypes": ["action", "feat"]
  },
  "activity": {                    // custo de tempo
    "mode": "exploration",         // "encounter" | "exploration" | "downtime"
    "durationSeconds": 600,        // 10 min
    "variants": [                  // escolhas que mudam o tempo
      { "id": "1h", "label": "…Extended", "durationSeconds": 3600,
        "modifiers": { "healMultiplier": 2 } }
    ],
    "pending": true                // D10: fica suspensa até o tempo avançar
  },
  "targeting": {
    "rangeType": "touch",          // "self"|"touch"|"ranged"|"emanation"|"burst"
    "rangeFeet": null,             // usado quando rangeType = ranged/emanation
    "allowSelf": true,
    "allyOnly": true,
    "requiresWilling": true,
    "maxTargets": { "base": 1,
      "scaling": [                 // Ward Medic
        { "when": "proficiency:medicine:expert",    "value": 2 },
        { "when": "proficiency:medicine:master",    "value": 4 },
        { "when": "proficiency:medicine:legendary", "value": 8 }
      ]
    },
    "requiresLineOfEffect": true
  },
  "resolution": {
    "type": "skill-check",         // "none"|"skill-check"|"attack"|"save"|"formula"
    "statistic": "medicine",
    "dcOptions": [                 // DC escolhido pelo curandeiro
      { "dc": 15, "requires": "trained",   "bonusHP": 0  },
      { "dc": 20, "requires": "expert",    "bonusHP": 10 },
      { "dc": 30, "requires": "master",    "bonusHP": 30 },
      { "dc": 40, "requires": "legendary", "bonusHP": 50 }
    ],
    "outcomes": {
      "criticalSuccess": { "heal": "4d8 + @bonusHP", "removeConditions": ["wounded"] },
      "success":         { "heal": "2d8 + @bonusHP", "removeConditions": ["wounded"] },
      "failure":         {},
      "criticalFailure": { "damage": "1d8" }
    },
    "requirements": [
      { "type": "equipment", "slug": "healers-toolkit",
        "message": "TROVADOR-ASSIST.Req.HealersToolkit" }
    ]
  },
  "cooldowns": [
    {
      "id": "treat-wounds-immunity",
      "appliesTo": "target",
      "scope": "global",           // "global" | "per-origin"  (A3)
      "basis": "worldTime",        // "worldTime" | "event" | "daily"
      "durationSeconds": 3600,
      "anchor": "activity-start",  // A4: começa no início dos 10 min
      "effectUuid": "Compendium.pf2e.feat-effects.Item.Lb4q2bBAgxamtix5",
      "overrides": [               // feats que mudam a imunidade
        { "when": "origin:feat:continual-recovery",
          "scope": "per-origin", "durationSeconds": 600 }
      ],
      "applyOn": ["criticalSuccess","success","failure","criticalFailure"]
    }
  ]
}
```

Contraste obrigatório — o mesmo campo `scope` separa as duas curas (A3):

```jsonc
// treat-wounds  → qualquer curandeiro fica bloqueado
{ "id": "treat-wounds-immunity", "scope": "global", "durationSeconds": 3600,
  "anchor": "activity-start",
  "overrides": [{ "when": "origin:feat:continual-recovery",
                  "scope": "per-origin", "durationSeconds": 600 }] }

// battle-medicine → só ESTE curandeiro fica bloqueado, por 1 dia
{ "id": "battle-medicine-immunity", "scope": "per-origin", "durationSeconds": 86400,
  "anchor": "resolution",
  "effectUuid": "Compendium.pf2e.feat-effects.Item.2XEYQNZTCGpdkyR6",
  "overrides": [{ "when": "target:feat:godless-healing", "durationSeconds": 3600 }] }
```

As duas imunidades são **independentes**: estar imune a Treat Wounds não impede
Battle Medicine, e vice-versa. E `scope: "per-origin"` só funciona porque o
efeito carrega `system.context.origin.actor` — sem isso, a distinção se perde.

Regras do formato:

- `when` usa **roll options** do PF2e resolvidas pelo adaptador — nunca
  condicionais em código.
- `applyOn` permite o caso do **Shield** (`["reaction:shield-block"]`) e o de
  Treat Wounds (aplica em qualquer resultado, inclusive falha — A3).
- `basis: "event"` cobre Treat Poison/Disease ("até o próximo save do alvo").
- `basis: "daily"` cobre "once per day" / "until your next daily preparations".
- Um `ActionSpec` **sem** `resolution` e **só com** `cooldowns` é válido — é
  como se registra um "não pode de novo por X" puro.

---

### 2.1 Campos acrescentados na FASE 9a (1.5.0)

| Campo | Onde | Para quê |
|---|---|---|
| `targeting.filters` | `[{when\|anyOf\|allOf, label}]` | o alvo precisa cumprir; falha = `not-applicable` com o `label` como motivo |
| `targeting.rangeScaling` | `[{when, value}]` | alcance aumentado por feat |
| `maxTargets.formula` | string `@actor…` | número de alvos lido da ficha (mín. 1) |
| `variants[].*` | qualquer campo | a variante sobrescreve tudo que declarar; `targeting` é mesclado |
| `effectTo` | `"origin"` | o efeito vai para quem age, não para o alvo |
| `effectValueFrom` | `"target-condition:<slug>"` | valor do efeito (badge) vindo do alvo |
| `effectPerOrigin` | bool | "já tem o efeito" só conta se for desta origem |
| `effectExclusive` | `"per-origin"` | remove o mesmo efeito desta origem dos outros antes de aplicar |
| `resolution.via: "check"` | `statistic`, `dc` | teste de perícia contra CD do alvo |
| cooldown `anchor: "effect-end"` | + `watchEffect` | nasce quando o efeito vigiado sai do portador |
| cooldown `basis: "turn"` | | dura até o fim do turno (sistema mede) |

Outros módulos registram catálogo e cooldowns pela API (`catalog.registrar`,
`cooldowns.registrar`) no hook `trovador-assistant.ready` (D1, D6).

---

## 3. `TargetResolver` — pedido 1 do Will

Entrada: token de origem + `targeting` do `ActionSpec`. Saída: lista de
`Candidate`, **nunca filtrada** — todo mundo aparece, com um estado:

```js
{
  tokenId, actorId, name, img,
  distance: 15,                      // pés, medido pela regra do sistema
  status: "eligible"                 // eligible | out-of-range | immune |
                                     // no-line-of-effect | unwilling |
                                     // not-applicable | already-affected
  reason: "Imune a Treat Wounds até 14:20 (faltam 43 min)",
  cooldownEndsAt: 1234567            // worldTime absoluto, quando aplicável
}
```

> **Decisão de UX:** mostrar alvos inelegíveis com o motivo é mais útil que
> escondê-los. O Will pediu explicitamente "informar quando eles estão imunes".

Ordem do algoritmo (o adaptador fornece cada peça):

1. **Universo de alvos** — membros da party (`game.actors.party.members`) com
   token na cena, mais qualquer token selecionado/alvejado manualmente.
   Tokens obtidos por `actor.getActiveTokens(true, true)`.
2. **Distância** — `token.distanceTo(alvo, { reach })` (A10). Para
   `rangeType: "touch"`, `reach` = reach desarmado da origem (A11), não 5 fixo.
3. **Elegibilidade de aliado** — `allyOnly` usa `alliance`; `allowSelf: false`
   remove a origem (A11).
4. **Line of effect** — `requiresLineOfEffect` faz teste de parede sólida
   (visibilidade é irrelevante; A11/pesquisa de regras). Implementação: raio
   canto-a-canto contra `canvas.walls`, com a ressalva de que fresta de 1 pé
   basta. Setting para desligar em mesas que não querem isso.
5. **Cooldown** — consulta ao `CooldownRegistry` (§4), que devolve `endsAt`.
6. **Aplicabilidade** — ex.: Treat Wounds em alvo com PV cheio → `not-applicable`.

---

## 4. `CooldownRegistry` — pedidos 3 e 4

Modelo único para as **cinco formas** de restrição que o PF2e usa:

| Forma | `basis` | `scope` | Exemplo |
|---|---|---|---|
| "temporarily immune for X" | worldTime | global | Treat Wounds (1 h) |
| "immune to **your** X for Y" | worldTime | per-origin | Battle Medicine (1 dia), Demoralize (10 min) |
| "can't do this again for X" | worldTime | per-origin (na própria origem) | Shield (10 min) |
| "Frequency: once per day" | daily | per-origin | feats e itens |
| cooldown por evento | event | global | Treat Poison ("até o próximo save") |

**Armazenamento — regra de ouro:** sempre que existir um **efeito de compêndio**
correspondente (A6), a verdade é o **efeito no ator**, e quem o expira é o
`EffectTracker` do sistema. O módulo só o cria com `system.context.origin`
preenchido (para o escopo per-origin) e o lê de volta. Cooldowns sem efeito de
compêndio ficam em `actor.flags["trovador-assistant"].cooldowns[]` com
`{ startedAt, endsAt }` **absolutos** — nunca contadores decrescentes.

Criação de efeito (padrão canônico do sistema, ver `research/00_api_pf2e.md` §2):

```js
const src = (await fromUuid(UUID)).toObject();
src.system.context = {
  origin: { actor: healer.uuid, token: healerToken?.uuid ?? null,
            item: item?.uuid ?? null, spellcasting: null,
            rollOptions: item?.getOriginData().rollOptions ?? [] },
  target: { actor: target.uuid, token: targetToken?.uuid ?? null },
  roll: null
};
src.system.start = { value: activityStartWorldTime, initiative: null }; // A4
await target.createEmbeddedDocuments("Item", [src]);   // via SocketBridge (D7)
```

Consulta:

```js
isOnCooldown(target, spec, origin) →
  target.itemTypes.effect.some(e =>
    e.sourceId === spec.effectUuid && !e.isExpired &&
    (spec.scope === "global" || e.system.context?.origin.actor === origin.uuid))
```

`ItemPF2e.createDocuments` já bloqueia a criação quando `actor.isImmuneTo(...)`
(com `pf2e.automation.iwr` ligada) — o módulo **checa antes** para poder avisar
na UI, e confia no sistema como segunda barreira.

---

## 5. `ResolutionEngine` + `AssistDialog` — pedidos 2 e 3

Fluxo completo de uma ação:

```
gatilho (ficha / HUD / card de chat / macro)
   │
   ▼  ActionCatalog.match(item) → ActionSpec
TargetResolver.resolve(originToken, spec) → Candidate[]
   │
   ▼  AssistDialog (DialogV2)
       • lista de candidatos com status e motivo
       • seleção múltipla até maxTargets (Ward Medic)
       • escolha de DC / variante (1 h dobra a cura)
       • avisos de requisito (healer's toolkit)
       • botão: "Resolver agora"  |  "Declarar (10 min)"   ← D10
   │
   ▼  ResolutionEngine
       1. valida requisitos           → aborta com motivo
       2. rola (ou aplica sem rolagem)
       3. aplica outcome por alvo     (cura, dano, condições, efeitos)
       4. aplica cooldowns            (§4), ancorados em activity-start
       5. posta card de chat com o resumo e botões de desfazer
       6. se activity.pending → não faz 2-4 agora; enfileira (§7)
```

Toda escrita passa pelo `SocketBridge` (D7). O card de chat é a trilha de
auditoria: o Will consegue ver o que foi aplicado e desfazer.

---

## 6. `TimeService` — pedido 5

**Não é um motor de duração (D4).** É uma fachada fina + diagnóstico.

```js
TimeService = {
  now()                       // game.time.worldTime
  units()                     // { secondsPerMinute, minutesPerHour, hoursPerDay,
                              //   secondsPerHour, secondsPerDay } de
                              //   game.time.calendar.days — NUNCA 3600 hard-coded
  advance(seconds, options)   // GM: game.time.advance; jogador: via socket ao GM
  format(worldTime)           // cascata: EionDayNight → S&S → SimpleCalendar →
                              //   game.time.calendar.format SÓ se nenhum deles
                              //   estiver ativo (A16: o calendário nativo deste
                              //   mundo é gregoriano e mostraria a data errada)
  onChange(handler)           // wrapper idempotente sobre updateWorldTime
}
```

Listener padrão (o único do módulo):

```js
Hooks.on("updateWorldTime", async (worldTime, dt, options, userId) => {
  if (game.users.activeGM !== game.user) return;      // D7: um só cliente
  if (options?.["trovador-assistant"]?.internal) return; // anti-recursão
  await PendingQueue.reconcile(worldTime);            // idempotente: resolve E desfaz
});
```

**Regra de ouro do tempo:** estado absoluto, nunca delta acumulado. Recalcular
`concluída = worldTime >= endsAt` a cada tick resolve avanço **e** retrocesso com
o mesmo código. Efeitos irreversíveis (mensagem de chat, consumo de recurso) só
disparam com `dt > 0` e com marca d'água `lastProcessedTime`.

### 6.1 Diagnóstico da ponte de calendário (`Diagnostics`)

Porque o pedido 5 provavelmente já é nativo (A1), o módulo entrega um **autoteste**
acessível por botão nas settings, que reporta:

| Checagem | Esperado |
|---|---|
| `CONFIG.time.roundTime` | `6` (o PF2e define no `init`) |
| setting `pf2e.automation.removeExpiredEffects` | ligada |
| setting `pf2e.automation.iwr` | ligada |
| avanço de 60s pelo calendário altera `game.time.worldTime`? | sim (medido ✅) |
| **há encontro iniciado?** | **se sim, o PF2e NÃO expira efeitos por tempo (A17)** |
| `game.time.calendar.days` traz as unidades? | sim |
| rodada de combate avança `worldTime` em 6s? | sim |
| módulos de calendário detectados e qual escreve em `core.time` | informativo |

**Medido (A15): o fork EionDayNight escreve em `core.time`.** O shim de
calendário **sai do escopo** — a setting `calendarShim` some.

O que fica no lugar dele é a **correção de A17, confirmada em teste**: com um
encontro ativo e iniciado, o PF2e pula o `effectTracker.refresh()` no
`updateWorldTime`, então avançar 1 hora durante um combate deixa a imunidade de
Treat Wounds pendurada. A correção não é varrer efeitos na mão — é **chamar o
refresh do próprio sistema** quando ele se recusa a chamá-lo:

```js
Hooks.on("updateWorldTime", async (worldTime, dt) => {
  if (game.users.activeGM !== game.user) return;
  if (!game.combat?.started) return;                  // o sistema já cuidou
  if (Math.abs(dt) <= CONFIG.time.roundTime) return;  // avanço de rodada: NÃO tocar
  await game.pf2e.effectTracker.refresh({ resetItemData: true });
});
```

A guarda `|dt| <= roundTime` é o que torna isso seguro: o PF2e pula o refresh em
combate de propósito, porque na fronteira exata (`remaining === 0`) a expiração
depende da iniciativa do combatente do turno. Um avanço de rodada cai nessa
fronteira; saltos de minutos ou horas estão muito além dela. Usar o refresh do
sistema também faz a correção valer para **todos** os efeitos, não só os do
módulo, e respeitar `removeExpiredEffects`, `primaryUpdater` e o desempate por
iniciativa de graça. É a correção real do pedido 5.

---

## 7. `PendingQueue` — pedido 6

Uma atividade declarada vira um registro em world setting
(`trovador-assistant.pendingActivities`), não em flag de ator (sobrevive a troca de
cena e é visível para o GM):

```jsonc
{
  "id": "uuid-v4",
  "specId": "treat-wounds",
  "variantId": "1h",
  "originActorUuid": "Actor.xxx",
  "targets": ["Actor.yyy"],
  "declaredAt":  1000,          // worldTime absoluto da declaração
  "resolvesAt":  1600,          // declaredAt + duração
  "payload": { "dc": 20, "bonusHP": 10 },
  "state": "pending",           // pending | resolved | cancelled | interrupted
  "resolvedAt": null
}
```

Comportamento:

- **Declarar** → cria o registro, posta card no chat ("Fulano começou a Tratar
  Ferimentos em Beltrano — conclui em 10 minutos"), e **já aplica o cooldown
  ancorado no início** quando o `ActionSpec` pede (A4).
- **Reconciliar** (a cada `updateWorldTime`) → todo registro `pending` com
  `resolvesAt <= worldTime` é resolvido pelo `ResolutionEngine`; todo registro
  `resolved` cujo `resolvesAt > worldTime` (o GM voltou o relógio) é **desfeito**.
- **Interromper** — entrar em combate, o ator ficar Dying, ou o GM clicar em
  "cancelar" muda o estado para `interrupted`/`cancelled`. Setting: "combate
  interrompe atividades pendentes" (ligada por padrão).
- **Painel** (`PendingPanel`) — lista lateral do GM com o que está pendente,
  quanto falta em tempo de jogo, e botões *Resolver agora* / *Cancelar* /
  *Avançar o relógio até a conclusão*.
- **Sobreposição permitida** — Refocus pode acontecer junto de outra atividade de
  10 min (regra oficial). A fila **não** força exclusividade; só avisa.

---

## 8. Contrato `SystemAdapter`

```js
class SystemAdapter {
  static get systemId() {}                       // "pf2e"

  // --- descoberta ---
  matchAction(item, catalog) {}                  // item → ActionSpec | null
  getRollOptions(actor, item) {}                 // para resolver os "when"
  getProficiencyRank(actor, statistic) {}        // "trained"|"expert"|...

  // --- alvos ---
  getPartyMembers() {}                           // CreatureLike[]
  getTokensFor(actorLike) {}
  measureDistance(originToken, targetToken, { reach }) {}
  getUnarmedReach(token) {}                      // A11: touch = reach desarmado
  hasLineOfEffect(originToken, targetToken) {}
  isAlly(originActor, targetActor) {}

  // --- efeitos e cooldowns ---
  async applyEffect(targetActor, effectUuidOrSource, context) {}
  findCooldownEffect(actor, spec, originActor) {}
  isImmuneTo(actor, effectLike) {}

  // --- resolução ---
  async rollCheck(actor, statistic, dc, options) {}
  async applyHealing(actor, formula, context) {}
  async applyDamage(actor, formula, context) {}
  async setCondition(actor, slug, value) {}

  // --- reações (pedido 4) ---
  registerReactionWatchers(engine) {}

  // --- UI ---
  injectSheetUI(sheetApp, rootEl, open) {}
  injectChatButtons(message, html) {}
}
```

---

## 9. Adaptador PF2e — pontos sensíveis

- **Distância:** espelhar `measureDistanceOnGrid` do sistema —
  `floor(dd*1.75 + d*1.5 + s)` com a redução de 1 quando `reach === 10` e há mais
  de uma diagonal. Nunca `canvas.grid.measurePath` cru (A10).
- **Chave estável:** `item.sourceId` (`_stats.compendiumSource`), **não**
  `flags.core.sourceId` (legado v11) e **não** `_id`.
- **Detecção de Shield Block (pedido 4):** o gatilho é a **reação**, não a
  expiração. Vigiar, nesta ordem de preferência:
  1. criação do efeito/uso do item `shield-block` (hook `createItem` /
     `pf2e.` roll de reação);
  2. queda de `system.attributes.shield.hp` num ator que tem o
     `Spell Effect: Shield` ativo;
  3. botão manual no card de chat, como rede de segurança.
  Ao detectar: remover `Spell Effect: Shield` e aplicar
  `Effect: Shield Immunity` (10 min) **na origem**. Se o cantrip só expirou,
  **não** aplicar nada (A5).
  **Recarga:** os 10 minutos são a recarga do cantrip. Quem expira é o
  `EffectTracker` do sistema; o módulo garante que o jogador não fique preso de
  três formas: (i) consulta sempre `!e.isExpired`, nunca a mera presença do
  efeito; (ii) o `Diagnostics` reprova a configuração se
  `pf2e.automation.removeExpiredEffects` estiver desligada; (iii) o
  `CooldownRegistry` faz uma varredura de segurança no `updateWorldTime` e
  remove, no ator, os efeitos de cooldown do módulo que já venceram e que o
  sistema deixou para trás.
- **Turnos:** usar `combatTurnChange` (todos os clientes) em vez de
  `pf2e.startTurn`/`endTurn` (só GM designado, A13), exceto quando a ação *deve*
  rodar só no GM.
- **Imunidade nativa:** checar `actor.isImmuneTo(effectSource)` antes de aplicar,
  para poder explicar na UI.

---

## 10. Árvore de arquivos

```
module/
  module.json
  LICENSE  README.md  CHANGELOG.md
  lang/{en.json,pt-BR.json}
  styles/trovador-assistant.css
  templates/{assist-dialog.hbs,pending-panel.hbs,catalog-config.hbs}
  data/
    catalog/
      medicine.json        # Treat Wounds, Battle Medicine, Treat Poison/Disease
      focus.json           # Refocus e afins
      defense.json         # Shield, Raise a Shield
      buffs.json           # Heroism, Soothe, Bless, Lay on Hands…
      exploration.json     # Repair, Identify Magic, Take a Breather…
    schema/action-spec.json
  scripts/
    main.js
    core/{ActionCatalog,TargetResolver,CooldownRegistry,ResolutionEngine,
           TimeService,PendingQueue,SocketBridge,SystemAdapter,
           AdapterRegistry,Diagnostics,constants}.js
    adapters/pf2e/{PF2eAdapter,distance,effects,reactions,party}.js
    adapters/dnd5e/Dnd5eAdapter.js          # stub
    apps/{AssistDialog,PendingPanel,CatalogConfigApp}.js
```

## 11. Settings previstas

| Chave | Escopo | Padrão | O que faz |
|---|---|---|---|
| `enforceRange` | world | `true` | bloquear ou só avisar quando fora de alcance |
| `enforceLineOfEffect` | world | `false` | teste de parede sólida |
| `pendingActivities` | world | `true` | D10 — modo suspenso |
| `combatInterruptsPending` | world | `true` | entrar em combate interrompe |
| `autoShieldImmunity` | world | `true` | pedido 4 |
| `refreshEffectsDuringCombat` | world | `true` | corrige A17: expira efeitos quando o relógio salta durante um combate |
| `showIneligibleTargets` | client | `true` | mostrar alvos inelegíveis com motivo |
| `debugLog` | client | `false` | log verboso |

## 12. Conflitos conhecidos (D1)

Detectar no `ready` e avisar uma vez, com opção de desligar o subsistema do
Trovador Assistant correspondente:

| Módulo | Sobreposição |
|---|---|
| `pf2e-automations` | aplica efeitos por ação; pode duplicar o passo 3 do §5 |
| `pf2e-action-support` (arquivado) | idem |
| `pf2e-toolbelt` (Target Helper) | fluxo de alvos no card de chat |
| `xdy-pf2e-workbench` | auras e Basic Action Macros |
| `times-up` / `about-time` | fila de tempo paralela |
