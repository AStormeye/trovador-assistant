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

## Análise de consistência (§4.1) — 2026-09-24, antes de codar

| achado | tipo | resolução |
|---|---|---|
| 7 estados na arquitetura, 6 na FASE 3, 5 no CSS | ambiguidade | `STATUS` em `TargetResolver.js` virou a fonte de verdade; CSS completado |
| settings `enforceRange` / `enforceLineOfEffect` / `showIneligibleTargets` | — | já registradas na FASE 1, nomes batem |

## Checklist de requisitos (§4.2)

- [x] "quem está no alcance" é verificável: a régua do módulo tem de dar o mesmo
      número que `token.distanceTo` do sistema, alvo a alvo.
- [x] Cobre o caso de falha: alvo fora de alcance, atrás de parede, indisposto e
      inimigo têm cada um seu estado próprio, distinguível.
- [x] Julgável sem abrir o código: `research/fase3-teste-alvos.js` imprime as
      duas réguas lado a lado e uma tabela por tipo de ação.
- [x] Caso-limite coberto: 4 diagonais = 30 ft, e alcance 10 alcançando 2
      diagonais (a exceção do CRB que a contagem ingênua erra).
- [ ] Caso-limite NÃO coberto: criaturas Grandes+ medidas por borda em vez de
      centro. O fallback trata, mas o caminho principal é o do sistema e não foi
      testado com token Grande. Fica para a cena de teste.
- [ ] Caso-limite NÃO coberto: elevação. Implementada no fallback; não testada.

## HANDOFF — FASE 3
```
- Data / agente: 2026-09-24 / Claude (sessão com o Will)
- Status final: CÓDIGO PRONTO — aguardando cena de teste e verificação

- O que foi feito:
  adapters/pf2e/distance.js  medir() delega a token.distanceTo (helper do
                             SISTEMA, A10) e só cai no espelho próprio quando
                             não há TokenPF2e. O espelho reproduz
                             floor(dd*1.75 + d*1.5 + reta) e a reducao do
                             alcance 10 na diagonal. temLinhaDeEfeito() testa
                             paredes de MOVIMENTO, não de visão.
  adapters/pf2e/party.js     membros/tokensDe/universo (party + alvejados +
                             selecionados), ehAliado (com a regra "you don't
                             count as your own ally"), ehDisposto (heurística
                             por alliance), reachDesarmado.
  core/TargetResolver.js     STATUS (fonte de verdade dos 7 estados), resolver()
                             devolvendo Candidate[] com status, reason, blocked,
                             distance; maxAlvos() com o scaling do Ward Medic;
                             ordenação elegíveis-primeiro-depois-por-distância.
  PF2eAdapter                implementa getUniverse, measureDistance,
                             getUnarmedReach, hasLineOfEffect, isAlly,
                             isWilling, getRollOptions, getProficiencyRank.
  SystemAdapter              contrato ampliado: getUniverse, isWilling,
                             checkApplicability.
  main.js                    TrovadorAssistant.targets.{resolve,describe,STATUS}
  i18n 70 chaves, paridade ok. Versão 0.3.0.
  research/fase3-teste-alvos.js — macro de conferência.

- O que ficou pendente:
  A cena de teste (ver o cabeçalho do fase3-teste-alvos.js) e a verificação.
  Enquanto não rodar, a FASE 3 não fecha.

- Decisões tomadas (e por quê):
  * NUNCA filtrar a lista de candidatos. Alvo inelegível aparece com o motivo.
    Foi o pedido explícito do Will ("informar quando eles estão imunes"), e
    esconder faria o jogador perguntar onde foi parar o aliado.
  * allyOnly é a ÚNICA exceção: um inimigo não é "alvo inelegível" de um buff em
    aliados, é alguém que a ação não contempla. Ele nem entra na lista.
  * `blocked` é separado de `status`: com enforceRange desligada, um alvo fora de
    alcance continua com status out-of-range mas deixa de ser bloqueado. A UI usa
    `blocked`; o motivo continua visível.
  * touch = reach desarmado, nunca 5 fixo (A11).
  * Linha de efeito usa paredes de MOVIMENTO, porque no PF2e visibilidade é
    irrelevante — janela e grade não bloqueiam. Setting desligada por padrão,
    porque o julgamento final é do Mestre.
  * checkApplicability fica no adaptador e só é chamado quando há ActionSpec
    completo: imunidade é assunto da FASE 4, e o TargetResolver não pode
    depender dela para funcionar.

- Próximo agente deve saber:
  * A FASE 4 preenche PF2eAdapter.checkApplicability(ator, spec, origemAtor) e
    devolve { status, detalhe, endsAt }. É o único ponto que precisa mudar para
    a imunidade aparecer na lista de alvos — o TargetResolver já a espera.
  * O motivo da imunidade deve vir formatado com TimeService.format /
    formatDuration, no formato "Imune a Treat Wounds até 14:20 (faltam 43 min)".
  * STATUS em TargetResolver.js é a fonte de verdade. Estado novo entra lá
    primeiro, depois no CSS e nas duas traduções.
```
