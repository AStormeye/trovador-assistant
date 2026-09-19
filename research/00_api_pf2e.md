# 00 — API do sistema PF2e (verificado no código, v8.5.1)

Fonte: clone de `github.com/foundryvtt/pf2e`, commit `caaf71e` (2026-09-18).
`system.pf2e.json` declara `compatibility: { minimum: "14.361", verified:
"14.367", maximum: "14" }` — **a linha 8.x é Foundry v14**. A linha 7.x é v13.
Confirme `game.system.version` e `game.release.generation` em runtime (FASE 0).

O código usa a constante `SYSTEM_ID` (`"pf2e"` ou `"sf2e"`). Use `game.system.id`.

## 1. `EffectPF2e` — `system`

```ts
{
  level: { value: number },
  traits: { otherTags: string[], value: EffectTrait[] },
  duration: {
    value: number,                                     // initial -1
    unit: "rounds"|"minutes"|"hours"|"days"|"unlimited"|"encounter",
    expiry: "turn-start"|"turn-end"|"round-end"|null,  // TRÊS valores, não dois
    sustained: boolean                                 // só informativo
  },
  tokenIcon: { show: boolean },
  unidentified: boolean,
  start: { value: number, initiative: number|null },   // worldTime na criação
  badge: EffectBadge|null,
  fromSpell: boolean,
  context: EffectContextData|null
}
```

Normalização (`prepareBaseData`): `unlimited`/`encounter` → `expiry = null`;
caso contrário `expiry ||= "turn-start"`.

Unidades → segundos (`abstract-effect/values.ts`):
`{ rounds: 6, minutes: 60, hours: 3600, days: 86400 }`.

### `context`

```ts
{
  origin: { actor: ActorUUID, token: TokenDocumentUUID|null, item: ItemUUID|null,
            spellcasting: {...}|null, rollOptions: string[] },
  target: { actor: ActorUUID, token: TokenDocumentUUID|null }|null,
  roll:   { total: number, degreeOfSuccess: 0|1|2|3|null }|null
}
```

Gera roll options `effect:origin`, `effect:origin:item`,
`effect:context:check:outcome:<n>`, `effect:from-spell`, etc.

### `badge` — `counter` | `value` | `formula`
`formula` com `evaluate: true` é rolado no `_preCreate`, postado no chat e
convertido em `value`. `reevaluate` re-rola em `turn-start`/`turn-end`.

## 2. Aplicar efeito em outro ator (padrão canônico)

```js
const effect = await fromUuid(uuid);
const src = foundry.utils.mergeObject(effect.toObject(), {
  _id: null,
  system: {
    context: {
      origin: { actor: actor.uuid, token: token?.uuid ?? null, item: item.uuid,
                spellcasting: null, rollOptions: item.getOriginData().rollOptions },
      target: { actor: target.uuid,
                token: target.getActiveTokens(true, true).at(0)?.uuid ?? null },
      roll: null
    },
    traits: { value: traits }
  }
});
await target.createEmbeddedDocuments("Item", [src]);
```

- **Chave estável:** `item.sourceId` = `_stats.duplicateSource ??
  _stats.compendiumSource`. **Não** use `flags.core.sourceId` (legado v11) nem `_id`.
- `ItemPF2e.createDocuments` **já filtra** sources para os quais
  `actor.isImmuneTo(...)` é verdadeiro (com `pf2e.automation.iwr` ligada) e emite
  `PF2E.Damage.IWR.ActorIsImmune`. Também deleta duplicatas expiradas do mesmo
  `compendiumSource`.
- **O sistema não tem socket genérico.** `scripts/socket.ts` só atende
  `itemTransfer`, `refreshSceneControls`, `showSheet`. Use socketlib.
- **Gate de escrita canônico:** `actor.primaryUpdater` (GM ativo → dono →
  primeiro com permissão) ou `game.users.activeGM === game.user`.

## 3. `game.pf2e.effectTracker`

- `effects`: só efeitos de duração finita, ordenados por tempo restante.
- `auraEffects`: `Collection` chaveada por uuid.
- Públicos: `register(effect)`, `unregister(effect)`,
  `refresh({resetItemData})`, `onEncounterEnd(encounter)`.
  **Não existe `removeExpired` público** (é privado, chamado por `refresh`).
- `refresh()` só deleta se `pf2e.automation.removeExpiredEffects` estiver ligada
  e se `actor.primaryUpdater === game.user`.
- Chamado por: `updateWorldTime` (só fora de combate), `EncounterPF2e#_onUpdate`
  (mudança de turno/rodada), `#_onDelete` (fim do encontro).

### Onde a duração é decrementada — resposta direta

**Tudo é `worldTime`.** `calculateRemainingDuration`:

```ts
const remaining = start.value + duration.value * DURATION_UNITS[unit] + addend
                - game.time.worldTime;
result.expired = remaining <= 0;
if (remaining === 0 && combatant?.actor) { /* desempate por iniciativa */ }
```

Rodadas viram segundos porque `CONFIG.time.roundTime = 6` (definido no `init` do
PF2e) faz o núcleo avançar o relógio 6s por rodada. `start.initiative` só entra
**na fronteira exata** (`remaining === 0`), para decidir início vs fim de turno.
Efeito expirado tem todas as rule elements ignoradas, mesmo sem remoção automática.

## 4. Hooks

**Do PF2e (lista completa):** `pf2e.systemReady`, `pf2e.startTurn`,
`pf2e.endTurn`, `pf2e.damageRoll`, `pf2e.preReroll`, `pf2e.reroll`,
`pf2e.restForTheNight`.

**Armadilha:** `startTurn`/`endTurn` saem de `_onStartTurn`/`_onEndTurn`, que o
Foundry documenta como *"only executes for one designated GM user; if no GM
users are present this method will not be called"*. O terceiro argumento é o id
do **GM**, não de quem clicou. Para reagir em todos os clientes use
`combatTurnChange(combat, prior, current)`.

**Do núcleo:** `updateWorldTime(worldTime, dt, options, userId)`,
`combatTurnChange`, `createItem`/`updateItem`/`deleteItem`, `canvasReady`.

## 5. Imunidades

- Source: `system.attributes.immunities: ImmunitySource[]`
  (`{ type, exceptions? }`). Derivado: instâncias de `Immunity` com
  `test(statements)`.
- `actor.isImmuneTo(effect|conditionSlug)` — respeita a setting
  `pf2e.automation.iwr`; monta `item.getRollOptions("item")` e testa contra as
  imunidades.
- Imunidade custom via rule element:
  `{ "key": "Immunity", "type": ["custom"], "definition": [...] }`. `"custom"`
  não pode vir com outros tipos e exige `definition`.

### Efeitos de imunidade que o sistema já publica (não aplica sozinho)

| Efeito | UUID | Duração |
|---|---|---|
| Effect: Treat Wounds Immunity | `Compendium.pf2e.feat-effects.Item.Lb4q2bBAgxamtix5` | 1 hora |
| Effect: Battle Medicine Immunity | `Compendium.pf2e.feat-effects.Item.2XEYQNZTCGpdkyR6` | 1 dia |
| Effect: Shield Immunity | `Compendium.pf2e.spell-effects.Item.QF6RDlCoTvkVHRo4` | 10 min |
| Spell Effect: Shield | `Compendium.pf2e.spell-effects.Item.Jemq5UknGdMO7b73` | 1 rodada |
| Effect: Raise a Shield | `Compendium.pf2e.equipment-effects.Item.2YgXoHvJfrDHucMr` | 1 rodada |

Packs: `feat-effects`, `spell-effects`, `equipment-effects`, `other-effects`,
`campaign-effects`, `conditionitems`, `actionspf2e`, `spells-srd`.

**Padrão de aplicação** (é o que o sistema faz em Raise a Shield):

```js
const UUID = `Compendium.${game.system.id}.feat-effects.Item.Lb4q2bBAgxamtix5`;
if (target.itemTypes.effect.some(e => e.sourceId === UUID && !e.isExpired)) return; // já imune
const src = (await fromUuid(UUID)).toObject();
src.system.context = { origin: {...}, target: {...}, roll: null };
await target.createEmbeddedDocuments("Item", [src]);
```
Para escopo **per-origin** (Battle Medicine), compare
`e.system.context?.origin.actor === healer.uuid`.

## 6. Distância e alcance

**Use `token.distanceTo(alvo, { reach })`** (`canvas/token/object.ts`). Em grid
quadrado chama `measureDistanceCuboid(this.mechanicalBounds, ...)`.

```ts
const sorted = [nx, ny, nz].sort((a,b) => a-b);
const squares = { doubleDiagonal: sorted[0],
                  diagonal: sorted[1]-sorted[0],
                  straight: sorted[2]-sorted[1] };
// "10-foot reach can reach 2 squares diagonally" (CRB p.455)
const reduction = (squares.diagonal + squares.doubleDiagonal > 1 && reach === 10) ? 1 : 0;
const distance = Math.floor(squares.doubleDiagonal*1.75 + squares.diagonal*1.5
                          + squares.straight) - reduction;
return distance * gridDistance;
```

`floor(n*1.5)` reproduz 5/10/5/10 exatamente (1 diag = 5 ft, 2 = 15, 3 = 20,
4 = 30). O fator 1.75 é a aproximação com elevação. `mechanicalBounds` expande
tokens Tiny para 1 quadrado.

**O PF2e não configura `scene.grid.diagonals` do núcleo.** Régua de movimento usa
o motor do núcleo; **tudo que é regra** (alcance, reach, flanqueio, auras) passa
pelo `measureDistanceCuboid` proprietário. Espelhe `token.distanceTo`, ou o
módulo diverge do sistema.

Derivados úteis: `token.isAdjacentTo`, `token.canFlank(flankee, {reach})`,
`actor.getReach({ action: "attack" })`.

## 7. Party

```js
game.actors.party            // definido pela setting `pf2e.activeParty`,
                             // fallback: primeiro ator de tipo "party"
party.members                // CreaturePF2e[], de system.details.members[].uuid
actor.parties                // Set<PartyPF2e> — caminho inverso

members.flatMap(m => m.getActiveTokens(false, false))   // TokenPF2e[] na cena atual
members.flatMap(m => m.getActiveTokens(false, true))    // TokenDocument[]
member.getDependentTokens({ scenes: [scene], linked: true })  // cena específica
actor.getActiveTokens(true, true).at(0)                 // "o token principal"
```

## 8. `game.pf2e` (superfície pública)

`actions`, `compendiumBrowser`, `worldClock`, `effectPanel`, `effectTracker`,
`rollActionMacro`, `rollItemMacro`, `gm.*`, `system.sluggify`, `Check`,
`CheckModifier`, `ConditionManager`, `Modifier`, `Predicate`, `RuleElements`,
`StatusEffects`, e `settings` com
`automation.{flanking, reachEnforcement, removeEffects}`, `iwr`, `metagame`,
`tokens`, `variants`, `worldClock`.

Condições: `actor.getCondition(slug)`, `hasCondition`, `increaseCondition`,
`decreaseCondition`, `toggleCondition`.

## Fontes
`src/module/item/effect/{data,document}.ts` ·
`src/module/item/abstract-effect/{data,helpers,values}.ts` ·
`src/module/system/effect-tracker.ts` · `src/module/actor/base.ts` ·
`src/module/actor/data/iwr.ts` · `src/module/canvas/{helpers.ts,token/object.ts}` ·
`src/module/collection/actors.ts` · `src/module/actor/party/document.ts` ·
`src/scripts/{socket.ts,set-game-pf2e.ts,hooks/*.ts,macros/raise-a-shield.ts}` ·
https://github.com/foundryvtt/pf2e ·
https://foundryvtt.com/api/functions/hookEvents.combatTurnChange.html
