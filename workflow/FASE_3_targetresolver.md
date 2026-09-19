# FASE 3 — TargetResolver (pedido 1)

## Antes de começar
`01_ARQUITETURA.md` §3 e §9 · `research/00_api_pf2e.md` §6–7 ·
`research/02_regras_pf2e.md` §8.

## Objetivo
Dado um token e uma `targeting` spec, saber **quem pode ser alvo, quem não pode
e por quê** — com a distância medida pela mesma régua do sistema.

## Tarefas
1. `adapters/pf2e/distance.js`: espelhar `measureDistanceCuboid` —
   `floor(dd*1.75 + d*1.5 + s)` com a redução de 1 para `reach === 10`.
   Preferir `token.distanceTo(alvo, {reach})` quando disponível e usar a
   implementação própria só como fallback. **Nunca** `canvas.grid.measurePath` cru.
2. `adapters/pf2e/party.js`: `game.actors.party.members` + tokens via
   `getActiveTokens(true, true)`; unir com tokens alvejados/selecionados.
3. `getUnarmedReach(token)` — `rangeType: "touch"` usa isso, não 5 fixo (A11).
4. `core/TargetResolver.js`: produzir `Candidate[]` com `status` e `reason`
   (nunca filtrar). Cobrir `eligible`, `out-of-range`, `unwilling`,
   `not-applicable`, `no-line-of-effect`. O status `immune` fica **stub** até
   a FASE 4.
5. Line of effect atrás da setting `enforceLineOfEffect` (padrão off): raio
   canto-a-canto contra `canvas.walls`, visibilidade **irrelevante**.
6. `allowSelf`/`allyOnly`: "you don't count as your own ally".

## Como testar
Cena de teste com: alvo adjacente, alvo a 4 diagonais (deve dar 30 ft), alvo a
10 ft na diagonal com reach 10 (deve **entrar**), alvo atrás de parede, alvo
fora da party. Conferir cada distância contra a régua do próprio Foundry.

## O que NÃO fazer
Sem UI ainda (FASE 5) — teste por macro/console.

## HANDOFF — FASE 3
```
- Data / agente:
- Status final:
- O que foi feito:
- O que ficou pendente:
- Decisões tomadas (e por quê):
- Próximo agente deve saber:
```
