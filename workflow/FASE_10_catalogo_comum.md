# FASE 10 — Catálogo comum: magias de buff e ações de perícia

## Antes de começar
`PROGRESSO.md` · `research/12_candidatos_catalogo.md` · `01_ARQUITETURA.md` §2 e §2.1.

## Objetivo
Cobrir o que a mesa mais usa e o catálogo não tinha (o Will notou a falta do
Guidance), **sem tocar no motor** (R4): só JSON.

## Feito (2026-10-22)
- `data/catalog/spell-buffs.json` — 45 magias de buff do Player Core 1 e 2 com
  "Spell Effect" oficial, geradas por `research/ferramentas/build_buffs_magias.py`
  a partir do compêndio PF2e 8.6.1: Guidance, as 4 composições do Bard,
  Uplifting Overture, Stoke the Heart, Bless (aura), Bit of Luck, Protection,
  Runic Body, Haste, Enlarge, Fly, Resist Energy, Heroism já existia, etc.
  Imunidades: **Guidance** (1 h, global, efeito oficial "Effect: Guidance
  Immunity") e **Bit of Luck** (24 h, global, sintetizado; exclusivo por
  origem: "any previous bit of luck you cast ends").
- `data/catalog/skill-actions.json` — Scare to Death (imunidade 1 min), Pointed
  Question (1 h), Goblin Song (efeitos oficiais por grau).

## Limites conhecidos
- Magias que ganham alvos com o rank (Haste 7º, Fly 7º...) usam o número base.
- Goblin Song: a imunidade só nasce na falha crítica; o motor não aplica
  cooldown por grau → aviso no chat. Um alvo por uso.
- Bless / Incendiary Aura: aura no conjurador (o sistema distribui).

## Fica para a FASE 10b (precisa de peça no motor)
Treat Poison/Disease (`basis: "event"`), Administer First Aid, No Cause for
Alarm (teste contra vários alvos), Aid (estado "preparado"), cooldown por grau.

## HANDOFF — FASE 10
```
- Data / agente: 2026-10-22 / Claude
- Status final: dados prontos (dentro da 1.5.0), NÃO testados em mesa.
- Próximo agente deve saber: rodar a bateria; conferir 3 magias de cada tipo
  (alvo único, emanação, aura) e as duas imunidades.
```
