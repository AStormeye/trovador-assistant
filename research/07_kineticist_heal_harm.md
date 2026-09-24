# 07 — Kineticist, Heal/Harm e a API de void healing (2026-09-24)

Levantamento no AON + verificação arquivo a arquivo no repositório do sistema
(`foundryvtt/pf2e`, commit `caaf71e`). Pedido do Will: "pesquise as habilidades
de Kineticist" e "como incorporar o heal de 1 e 2 atos (e o harm, para quem tem
void healing)".

## 1. O aviso estrutural que muda como o catálogo é escrito

**Impulses do Kineticist não têm linhas rotuladas de Range/Targets/Duration.**
Nem no AON nem no JSON do sistema — o item de feat só tem `actionType, actions,
category, description, frequency, level, prerequisites, rules, traits`. Os
valores estão na prosa.

Consequência: **não existe campo estruturado para ler**, e todo alcance de
impulse neste catálogo foi derivado do texto. Cada entrada de `kineticist.json`
diz isso na sua `regra`. É uma fonte de erro conhecida, escrita onde vai ser
lida.

## 2. Imunidades e recargas do Kineticist

Varredura sobre os 115 feats com a trait `impulse`. As que entraram no catálogo:

| impulse | nv | trava | escopo |
|---|---|---|---|
| Ocean's Balm | 1 | "temporarily immune to healing from Ocean's Balm for 10 minutes" | global |
| Fresh Produce | 1 | "can't eat another piece of produce" (saciedade, 10 min) | global |
| Dash of Herbs | 6 | "temporarily immune to Dash of Herbs for 10 minutes" | global |
| Torrent in the Blood | 6 | "Each creature that benefited... temporarily immune... 10 minutes" | global |
| Spike Skin | 8 | "temporarily immune to this impulse for 1 hour" | global |
| Rebirth in Living Stone | 18 | "you can't do so again for 10 minutes" | auto-recarga |

Nenhuma tem possessivo, logo todas são globais pela regra de Temporary
Immunity (Player Core pg. 408). Ficaram de fora, por enquanto: Tree of Duality
(árvore num quadrado livre + emanação em volta dela), Ambush Bladderwort (a
fruta é consumível, a imunidade é de quem come), Command Elemental, Glacial
Prison, Witchwood Seed, Wiles on the Wind, Drowning Mist, Solar Detonation,
Infinite Expanse — todas imunidades de efeito **hostil**, fora do escopo do
módulo, que é o que se usa em si e em aliados.

**Não existe impulse equivalente ao cantrip Shield** (Hardness + Shield Block +
recarga de 10 minutos). Hardwood Armor e Metal Carapace deixam usar Shield Block
sem ter o feat, mas **nenhum dos dois tem recarga** — o escudo some e pode ser
refeito na hora. Shattershields tem Hardness, mas a recarga é por ação, não por
tempo. Ou seja: nada a acrescentar ao motor de reação.

### Um padrão que parece recarga e não é
Dezenas de impulses dizem "If you use this impulse again, any previous one
ends". Isso é **substituição de instância**, não cooldown. Modelar como
cooldown bloquearia um uso que a regra permite.

## 3. Heal e Harm

As duas são a MESMA magia em três formas, então entraram como `variants`:

| variante | Heal | Harm |
|---|---|---|
| 1 ação | toque | toque |
| 2 ações | 30 pés, +8 de cura no vivo | 30 pés, +8 de cura no morto-vivo |
| 3 ações | emanação 30 pés, todos, sem o +8 | idem |

Alvos: Heal = *"1 willing living creature or 1 undead"*; Harm = *"1 living
creature or 1 willing undead creature"*. **A assimetria é deliberada: o
"willing" fica sempre no lado CURADO.**

**Nenhuma das duas gera imunidade ou recarga** — confirmado no AON (sem linha
Frequency, sem "temporarily immune") e no JSON do sistema (`rules: []`, sem
campo `frequency`). O motor não pode inventar uma.

## 4. A API de void healing — e o erro que ela evita

```js
actor.system.attributes.hp.negativeHealing === true   // curado por void
actor.isAffectedBy("vitality")                        // true = ferido por vitality
```

O nome da propriedade **continua `negativeHealing`** depois do Remaster; não
existe `voidHealing` no código. A renomeação foi só de texto.

O trecho que decide, em `src/module/actor/base.ts`:

```ts
case "vitality": return !!this.system.attributes.hp?.negativeHealing;
case "void":     return !this.system.attributes.hp?.negativeHealing;
```

**O erro a não cometer:** decidir por trait `undead` ou por `modeOfBeing`. Um
**dhampir** tem `modeOfBeing === "living"`, não tem a trait `undead`, e mesmo
assim tem `negativeHealing === true` — é curado por Harm e ferido por Heal.
Quem olhasse o trait erraria com ele, que é justamente o caso que aparece em
mesa. Por isso o adaptador usa `isAffectedBy`, que é a decisão do próprio
sistema (R5).

Roll options, se algum dia forem úteis: `self:negative-healing` e
`target:negative-healing` (com hífen, não "void-healing"), além de
`self:mode:living|undead|construct`.

## 5. O que isso acrescentou ao formato

- **`variants`** — uma entrada, várias formas, sem duplicar a regra.
- **`targeting.healingType`** (`"vitality"` | `"void"`) e o estado novo
  **`harmful`**: o aliado que a ação FERIRIA aparece marcado, com o motivo, em
  vez de sumir ou de aparecer como elegível. É o erro clássico de mesa com um
  dhampir no grupo.
- **`maxTargets.all`** — área sem teto, para a emanação de 30 pés.

## 6. Em aberto

- Os alcances das impulses são derivados de prosa. Conferir antes de confiar.
- **Torrent in the Blood é um CONE de 30 pés**, e o módulo ainda não desenha
  cone (dívida da FASE 7). Está como raio de 30 pés: lista quem *poderia* ser
  pego, nunca deixa de fora quem poderia. Quem escolhe é o jogador.
- **Fresh Produce** usa a aura cinética, cujo raio é dinâmico no sistema
  (`@actor.flags.system.kineticist.auraRadius`). O catálogo fixa o valor base de
  10 pés.
- **Torrent in the Blood** diz "each creature **that benefited**" — quem não foi
  curado não fica imune. O módulo aplica a quem foi escolhido como alvo, que é a
  melhor aproximação sem ler o resultado criatura a criatura.
- **Medic Dedication** e outras formas com contador de usos ("once per day, you
  can use Battle Medicine on a creature that's temporarily immune") continuam
  fora: o `CooldownRegistry` ainda não tem a forma "N usos por período".
