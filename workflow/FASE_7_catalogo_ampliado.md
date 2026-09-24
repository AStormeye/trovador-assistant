# FASE 7 — Ampliação do catálogo

## Antes de começar
`01_ARQUITETURA.md` §2 · `research/02_regras_pf2e.md` §6–7 ·
`research/03_mercado_modulos.md` (o `ACTIONS.md` do pf2e-action-support é um
catálogo pronto do que automatizar — **referência, não dependência**).

## Pendência herdada da FASE 3

**Áreas direcionais não existem ainda.** `burst`, `cone` e `line` são tratados
como raio a partir de quem age. As regras reais (citadas em
`research/05_geometria_alcance.md`): burst nasce de um **canto de quadrado**
escolhido dentro do alcance; cone parte da **borda** de um quadrado do seu espaço
(ou do canto, se diagonal) e nunca sobrepõe você; line parte de você e atinge
quem tiver o espaço sobreposto. Bless, que entra nesta fase, é emanação — e
emanação já funciona, porque a medição borda a borda coincide com "from each
side of your space".

## Objetivo
Cumprir o "não deve se limitar às interações mencionadas" **sem tocar no motor**
(R4): tudo é JSON.

## Tarefas
1. `buffs.json` — completar com Lay on Hands, Bless (aura/emanação), Sound Body,
   Cleanse Affliction (cooldown por **caso da aflição**). Heroism e Soothe já
   entraram na FASE 5. **Atenção:** exceto Cleanse Affliction, nenhum destes gera
   imunidade; não invente cooldown.
2. `medicine.json` — completar com Treat Poison e Treat Disease usando
   `basis: "event"` ("até o próximo save"), e Administer First Aid.
3. `social.json` — Demoralize (30 ft, imunidade de 10 min per-origin,
   **em qualquer resultado**), Bon Mot, Rally.
4. `exploration.json` — o restante da tabela de §7 da pesquisa de regras,
   incluindo Rest for the Night (8 h) e Daily Preparations (1 h).
5. Suporte a `basis: "daily"` (Frequency: once per day / até as próximas daily
   preparations) — precisa de um gancho em `pf2e.restForTheNight`.
6. `apps/CatalogConfigApp.js` — janela para o Will ligar/desligar entradas e
   sobrescrever valores por mundo.
7. Documentar o formato em `module/README.md` para que o Will (ou um agente)
   adicione uma habilidade nova sem ler o código.

## Critério de aceite
Adicionar uma habilidade nova ao catálogo **não exige nenhuma alteração em
`core/` ou `adapters/`**. Se exigir, a abstração está errada → pendência (R4).

## HANDOFF — FASE 7
```
- Data / agente:
- Status final:
- O que foi feito:
- O que ficou pendente:
- Decisões tomadas (e por quê):
- Próximo agente deve saber:
```
