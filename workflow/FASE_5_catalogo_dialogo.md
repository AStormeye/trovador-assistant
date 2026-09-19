# FASE 5 — ActionCatalog + ResolutionEngine + AssistDialog (pedido 2)

## Antes de começar
`01_ARQUITETURA.md` §2 e §5 · `research/02_regras_pf2e.md` §1–4.
**Pré-requisito:** **G3 resolvido em 2026-09-18** — o recorte do MVP são as seis
entradas da tabela de P2 em `PROGRESSO.md`. Não adicione outras nesta fase.

## Objetivo
O jogador clica na habilidade, vê o pop-up com os alvos e seus estados, escolhe,
resolve — e o efeito e a imunidade caem sozinhos.

## Tarefas
1. `data/schema/action-spec.json` — schema JSON do `ActionSpec` (§2), com
   validação no carregamento e erro claro por entrada inválida.
2. `core/ActionCatalog.js` — carregar `data/catalog/*.json`, indexar por slug e
   uuid, permitir sobrescrita por mundo (settings) e por módulo de terceiros.
3. As **seis** entradas do MVP, e só elas:
   - `medicine.json` — **Treat Wounds** (4 DCs, variante de 1 h, Ward Medic 2/4/8,
     imunidade global de 1 h ancorada no início, override de Continual Recovery) e
     **Battle Medicine** (1 ação, não remove *wounded*, imunidade per-origin de
     1 dia, override de Godless Healing no alvo).
   - `focus.json` — **Refocus**: 10 min, sem alvo, sem rolagem, restaura 1 Focus
     Point, repetível até o teto do pool, **sem** exclusividade com outras
     atividades.
   - `defense.json` — **Shield / Shield Block** (cooldown por reação + recarga de
     10 min) e **Raise a Shield**.
   - `buffs.json` — **Heroism** (toque, 10 min) e **Soothe** (30 ft, willing,
     cura + buff de 1 min). Ambas **sem cooldown nenhum** — são o caso negativo
     que impede o motor de inventar imunidade onde a regra não tem.
4. `core/ResolutionEngine.js` — pipeline de 6 passos de §5, com o passo 6
   (enfileirar) apenas **stubado** (FASE 6 completa).
5. `apps/AssistDialog.js` (**DialogV2**): lista de candidatos com ícone, nome,
   distância, status e motivo; seleção múltipla até `maxTargets`; escolha de DC
   e variante; avisos de requisito (healer's toolkit); botões *Resolver agora* e
   *Declarar (10 min)*.
6. Gatilhos: botão na ficha, item do Token HUD, e um `game.modules.get(...).api`
   para macro.
7. Card de chat com o resumo por alvo (rolagem, grau, cura/dano, imunidade
   aplicada) e botão **desfazer**.

## Como testar
Treat Wounds com 3 aliados na cena, um deles já imune e outro fora de alcance:
o pop-up mostra os três com o motivo certo; resolver aplica cura só nos
elegíveis e imunidade em todos que foram tratados (inclusive em falha, A3).

## O que NÃO fazer
Não implementar a fila pendente aqui — o botão *Declarar* pode ficar desabilitado
até a FASE 6.

## HANDOFF — FASE 5
```
- Data / agente:
- Status final:
- O que foi feito:
- O que ficou pendente:
- Decisões tomadas (e por quê):
- Próximo agente deve saber:
```
