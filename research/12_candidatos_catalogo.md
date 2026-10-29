# 12 — Candidatos para o catálogo (2026-10-22)

Levantamento feito nos compêndios do PF2e 8.6.1 da mesa do Will: todo item de
Player Core 1 e 2 cujo texto tem "temporarily immune" (80 itens), mais os buffs
de aliado mais usados. Pedido do Will: "Guidance não está incluído".

Hoje o catálogo tem 28 ações (Heroism, Shield, Glass Shield, Soothe, Lay on
Hands, Rousing Splash, 6 do Kineticist, 8 manobras, Treat Wounds, Battle
Medicine, Parry, Take Cover, Command an Animal, Mount, Meld into Eidolon, Heal,
Harm) + o Hieromancer e as reações de ancestralidade (pelo eion-homebrew).

## Nível 1 — só dado (o motor já faz tudo)

| Ação | Fonte | Alvo | Efeito do sistema | Imunidade |
|---|---|---|---|---|
| **Guidance** | cantrip PC1 | 1 criatura, 30 pés | Spell Effect: Guidance | 1 h, **global** (sem possessivo) |
| **Bit of Luck** | magia 1 PC1 | 1 disposta, 30 pés | Spell Effect: Bit of Luck | 24 h, global |
| **Courageous Anthem** | composição PC1 | você + aliados, emanação 60 | Spell Effect: Courageous Anthem | — |
| **Rallying Anthem** | composição PC1 | idem | Spell Effect: Rallying Anthem | — |
| **Bless** | magia 1 PC1 | você + aliados, emanação 15 | Spell Effect: Bless | — (sustentável: usa o Sustentar da 1.5.0) |
| **Protection** | magia 1 PC1 | 1 criatura | Spell Effect: Protection | — |
| **Fascinating Performance** | feat de perícia PC1 | 1 observador | condição fascinated | 1 h, global |
| **Goblin Song** | feat ancestral PC1 | 1 inimigo, 30 pés | –1 status Perception/Will (efeito) | 1 h |
| **Pointed Question** | ação PC2 | não-aliado | — | 1 h |
| **Scare to Death** | feat de perícia PC1 | 1 inimigo, 30 pés | frightened / fleeing / morte | 1 min |

## Nível 2 — precisa de uma peça pequena no motor

| Ação | O que falta |
|---|---|
| **Treat Poison / Treat Disease** | `basis: "event"` (até o próximo save) — previsto na FASE 7 |
| **Administer First Aid** | escolher Stabilize × Stop Bleeding (variante) e CD pela condição |
| **No Cause for Alarm** | teste único contra a CD de cada alvo amedrontado numa emanação (hoje a via `check` é de um alvo) |
| **Aid** | preparar (1 ação) e a reação depois; precisa de "estado preparado" |
| **Snap Out of It! (Marshal)** | só aliados no aura do marshal com efeito mental — filtro por efeito ativo |
| **Stabilize** (cantrip) | filtro `target-condition:dying` (já existe) + remover a condição |

## Nível 3 — classes inteiras

Composições do Bard (Dirge of Doom, Song of Strength…), Champion's Aura e
reações do Champion, táticas do Commander (Battlecry), Marshal stances.

## Recomendação

Uma fase "FASE 10 — catálogo comum" com o Nível 1 inteiro (só JSON, R4) e
Treat Poison/Disease + Administer First Aid do Nível 2, que já estavam na
FASE 7. Guidance primeiro: é o cantrip mais usado do jogo e o caso exato que o
módulo existe para resolver (imunidade de 1 h que ninguém lembra).

## Atualização 2026-10-22 — feito na FASE 10
Pedido do Will: "veja as magias que também causam buff". Cruzei as 170 magias
do Player Core 1 e 2 que têm "Spell Effect" oficial e separei as 45 que
beneficiam aliados (ou são aura no conjurador): `data/catalog/spell-buffs.json`.
Ficaram de fora as só-pessoais (Mystic Armor, Fleet Step, formas de polimorfia),
as de debuff com save (Bane, Ill Omen...) e as reações com gatilho complexo.
Entraram também Scare to Death, Pointed Question e Goblin Song
(`skill-actions.json`). Fascinating Performance e No Cause for Alarm ficam para
a 10b (Perform com incapacitação; teste contra vários alvos).
