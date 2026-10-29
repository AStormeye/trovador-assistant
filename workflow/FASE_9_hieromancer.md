# FASE 9 — Hieromancer: Pronounce, Anoint e reações

## Antes de começar
`PROGRESSO.md` · `00_CONTEXTO.md` (D1–D10) · `01_ARQUITETURA.md` §2–5 ·
esta spec inteira, **com as decisões de §4 já respondidas pelo Will**.
Fonte das regras: `Core Rules/…/Hieromancer/Hieromancer_Class_Features_v2.md`
(Pronouncements, Anoint, Mandatos) e `Hieromancer_Class_Feats_v2.md`. O texto
está marcado `[DRAFT]`: tudo que for número (alcance, duração, imunidade) entra
como **dado**, para que mudar o livro seja mudar o JSON.

**Pré-requisito:** o pack `world.eion-hieromancer` gerado por
`Eion_Foundry_Hieromancer.js` (135 docs, IDs fixos) instalado na mesa.

## Objetivo
O Hieromancer clica em **Pronounce**, escolhe Blessing ou Malediction e 1 ou 2
ações. O painel mostra os Anointed (ou os inimigos) a 60 pés com o estado de
cada um — imune, fora de alcance, não ungido —, aplica o efeito, oferece a
Destiny quando foram 2 ações, e depois mostra um botão **Sustentar** por
pronunciamento ativo, que renova a duração e repete a Destiny. Quando o
pronunciamento acaba, a imunidade cai sozinha em cada criatura afetada.

---

## 1. Análise de consistência (feita antes de escrever código)

| Ponto | Situação | Consequência |
|---|---|---|
| **D1 autossuficiente** | O Hieromancer é homebrew do Eion; o Assistant é produto independente. | O catálogo do Hieromancer **não deve morar no Assistant**. Proposta E1: o `eion-homebrew` registra o próprio catálogo pela API. Ver §4, decisão P1. |
| **D2 núcleo agnóstico** | Sustain, Destiny, "um por turno" e imunidade no fim são padrões genéricos (Bard composições, Champion auras, Kineticist overflow). | Tudo que é novo vai para o núcleo como conceito genérico; o que é PF2e (Strike, roll options, traits holy/unholy, deidade) fica no adaptador. |
| **D4 / R5 duração** | O PF2e expira o efeito pelo `worldTime`. | Sustentar = **reescrever `system.start`/`duration` do efeito existente** no alvo, nunca um relógio nosso. Pesquisa obrigatória (§3, R-1): se o 8.6.1 tem Sustain nativo para efeitos, usar o dele. |
| **D6 / R4 dado, não `if`** | O catálogo já tem `variants`, `enemyOnly`, `outcomes` e cooldowns per-origin. | Blessing/Malediction e 1/2 ações viram `variants`. Anointed, Destiny e Sustain precisam de **campos novos do ActionSpec** (E2–E8), não de código com o nome "hieromancer". |
| **D7 / R7 uma escrita** | Imunidade nasce no FIM do efeito, um evento que acontece sem clique. | O ouvinte de fim de efeito roda **só no GM eleito**; o jogador nunca escreve. |
| **Tabela de cooldowns (§4 da arquitetura)** | "Immune to **your** Blessing/Malediction" tem possessivo. | Escopo **per-origin**, igual ao Demoralize. Blessing 10 min, Malediction 24 h. Âncora nova: **fim do efeito** (E7). |
| **Ordem das fases** | O PROGRESSO diz que a FASE 6 (pendentes) é a próxima. | Fazer a 9 antes da 6 é decisão de prioridade (P2). O Fulfill the Faith (exploração, 10 min–1 h) **depende** da FASE 6 e fica fora daqui. |
| **Efeitos que faltam no pack** | Existem Blessing, Malediction, as duas imunidades, Herald of Doom, Vision, Fated Bond, Discredit, Zealot, Foretold Blow. | Faltam **Effect: Anointed** (marca durável, com origem) e os efeitos das Destinies de feat (Chains of Faith, Ward of Faith). Entram pelo gerador do Eion, não pelo Assistant. |

---

## 2. Escopo

### 2.1 Entra nesta fase

**Pronounce** (`pronounce`, 1 ou 2 ações, alcance 60 pés)
- Variante **Blessing**: alvos = todos os Anointed elegíveis no alcance,
  selecionados de uma vez; aplica `Effect: Hieromancer's Blessing` com origem.
- Variante **Malediction**: 1 inimigo no alcance; aplica
  `Effect: Hieromancer's Malediction` com origem. Várias Maledictions podem
  coexistir, cada uma num inimigo diferente.
- **Anointed** = tem `Effect: Anointed` desta origem **ou** é a própria origem
  **ou** cultua a mesma deidade. Os demais aparecem com estado
  `not-anointed` e o motivo.
- **Imune** = tem a imunidade desta origem (per-origin). Aparece com o tempo
  restante, como já acontece no Demoralize.
- **Um por turno**: a ação com o trait *pronouncement* fica bloqueada até o
  fim do turno da origem depois de usada. Sustentar não conta.
- **Alcance 90 pés** com o feat Far-Reaching Voice (escala de dado, como o
  Ward Medic).

**Destiny** (só na variante de 2 ações)
- O painel lista as Destinies que o personagem **tem** e que servem para a
  variante escolhida. Cada Destiny é dado: de qual pronunciamento é, que item a
  concede, o que faz ao Pronunciar e ao Sustentar.
- Destinies desta fase:

| Destiny | De | Concedida por | Ação no motor |
|---|---|---|---|
| Ruin | Malediction | Harbinger | Strike com a arma favorita no alvo (via sistema); no acerto Frightened 1, no crítico 2 |
| Herald of Doom | Blessing | Harbinger 9 | escolher 1 Anointed sob a Blessing → efeito até o início do próximo turno |
| Vision | Malediction | Haruspex | escolher 1 aliado no alcance → efeito |
| Fated Bond | Blessing | Haruspex 9 | escolher 1 Anointed sob a Blessing → efeito |
| Faith | Blessing | Herald | escolher 1 aliado que **não** seria afetado (não ungido ou imune) → entra na Blessing; ao Sustentar pode trocar |
| Discredit | Malediction | Herald 9 | efeito no alvo da Malediction |
| Chains of Faith, Procession, Steadfast Litany, Ward of Faith | — | feats 4–8 | entram **como dado** se o motor da Destiny estiver pronto; nada de código próprio |

**Sustentar**
- Cada pronunciamento ativo vira uma **instância** (id, tipo, alvos, Destiny,
  início, teto de 1 minuto). O painel mostra um botão por instância.
- Sustentar estende o efeito em todos os alvos da instância até o início do
  próximo turno da origem, respeitando o teto de 1 minuto, e **repete a
  Destiny** (nova Strike do Ruin, novo efeito do Herald of Doom, etc.).
- Instância não sustentada acaba no início do turno seguinte da origem — quem
  acaba é o sistema, pela duração do efeito.

**Fim e imunidade**
- Quando o efeito de Blessing/Malediction **desta origem** sai de um alvo
  (expirou ou foi removido), o GM eleito aplica a imunidade per-origin:
  Blessing 10 min, Malediction 24 h, com os efeitos de imunidade que já
  existem no pack.

**Anoint** (preparação diária)
- Alvos: aliados dispostos, até o modificador de Carisma (mín. 1). Aliado
  sanctified (holy/unholy) aparece como `not-applicable` com o motivo.
- Aplica `Effect: Anointed` com origem e **remove os Anointed anteriores desta
  origem** ("any previous anointings you made end").
- Com o feat **Zealot**: uma escolha extra marca um dos ungidos (ou a origem)
  com `Effect: Zealot`.

**Reações (acionamento manual pelo painel)**
- **Harvest of Dread**: inimigo frightened no alcance → PV temporários na
  origem = metade do nível (mín. 1) + valor de frightened.
- **Foretold Blow**: aliado no alcance → `Effect: Foretold Blow`.
- **Distracting Sermon**: inimigo no alcance → Deception contra a CD de
  Percepção; no sucesso, Off-Guard no inimigo até o fim do Strike.
  (Mesmo formato das manobras: `outcomes` por grau.)

### 2.2 Fica fora (fase 9b ou depois)
- **Gatilhos automáticos das reações** (oferecer o Harvest of Dread quando o
  inimigo começa o turno amedrontado). Exige um subsistema de "prompt de
  reação" que o motor não tem.
- Feats que mexem na estrutura do pronunciamento: Pass Judgment, Unified
  Litany, Damning Spell, Call to the Fold, Unbroken/Eternal Litany, Penitent's
  Haste, Sweeping Ruin, Twofold Vision, Omen of Peril.
- Raise Effigy / Living Effigy (área que segura a Blessing).
- Fulfill the Faith (depende da FASE 6).
- As 20 magias: já têm automação nativa no pack do Eion e não passam pelo
  Assistant.

---

## 3. Tarefas

**R-1 Pesquisa (antes de codar, registrar em `research/09_hieromancer.md`)**
1. O PF2e 8.6.1 tem Sustain nativo para efeitos (`system.duration.sustained`,
   botão no painel de efeitos)? Se tiver, a E6 usa o dele.
2. Com a setting de remover efeitos expirados desligada, o efeito fica no ator
   como expirado: a E7 precisa ouvir `deleteItem` **e** a expiração por tempo.
3. Como o sistema expõe a deidade do personagem (`actor.deity`) e a arma
   favorita, para "cultua a mesma deidade" e para a Strike do Ruin.

**Motor (todas genéricas; nenhum `if` com "hieromancer")**

| Id | Extensão | Onde |
|---|---|---|
| E1 | `api.catalog.registrar(id, dados)`: outro módulo registra um arquivo de catálogo e de cooldowns. Validado pelo mesmo schema. | `ActionCatalog`, `CooldownRegistry`, `main.js` |
| E2 | `targeting.filters`: predicados sobre o alvo com contexto de origem: `effect-from-origin:<slug>`, `is-origin`, `same-deity`, `not-trait:holy`, `not-trait:unholy`; combinados em `any`/`all`. Falha vira estado `not-applicable` com motivo do dado. | `TargetResolver` + adaptador PF2e |
| E3 | `maxTargets.base: "all"` + `autoSelect`: seleciona todos os elegíveis. Também `maxTargets.formula` (`max(1, @actor.abilities.cha.mod)`). | `TargetResolver`, `AssistPanel` |
| E4 | `rangeFeet` com `scaling` por `when`, igual a `maxTargets`. | `TargetResolver` |
| E5 | Bloco `choices`: passos extras no painel depois da variante: escolha de **Destiny** (opções filtradas por `when` e por `of`) e **alvo secundário** (aliado com seus próprios `filters`). | `AssistPanel` |
| E6 | **Instâncias sustentáveis**: `sustain: { maxSeconds: 60, extendTo: "origin-turn-start", repeat: "destiny" }`. A instância vive nas flags do efeito (`flags.trovador-assistant.instancia`), não num registro paralelo; o painel agrupa por ela. | `ResolutionEngine`, `AssistPanel` |
| E7 | Cooldown com `anchor: "effect-end"` + `watchEffect: <uuid>`: nasce quando aquele efeito desta origem sai do alvo. Só no GM eleito. | `CooldownRegistry` |
| E8 | Cooldown com `basis: "turn"`: dura até o fim do turno da origem (um pronunciamento por turno). `appliesTo: "origin"`. | `CooldownRegistry` |
| E9 | Passos de Destiny (`do`): `apply-effect` (em `target`, `secondary`, `origin`), `strike` (arma favorita, pelo sistema, com `outcomes` por grau), `temp-hp` (fórmula). | adaptador PF2e |

**Dado**
1. `hieromancer.json` (ações `pronounce`, `anoint`, `harvest-of-dread`,
   `foretold-blow`, `distracting-sermon`) e `hieromancer-destinies.json`, com
   `regra` citando o livro em cada entrada, como no resto do catálogo.
2. Cooldowns: `hieromancer-blessing-immunity` (per-origin, 600 s,
   `effect-end`), `hieromancer-malediction-immunity` (per-origin, 86400 s,
   `effect-end`), `pronouncement-per-turn` (`basis: "turn"`).
3. Strings `pt-BR` e `en` (D9).

**Lado do Eion (gerador `build_foundry_hieromancer.py`, não o Assistant)**
1. `Effect: Anointed` (sem duração, até a próxima preparação diária).
2. Efeitos de Chains of Faith e Ward of Faith.
3. Se P1 = registrar pelo módulo: `eion-homebrew/data/trovador/*.json` e a
   chamada em `eion-hieromancer.js` dentro de `Hooks.once("trovador-assistant.ready")`.

---

## 4. Decisões (respondidas pelo Will em 2026-10-21)

**Respostas:** P1 = (a) catálogo no `eion-homebrew`, registrado pela API · P2 = FASE 9 antes da 6 · P3 = dividir em **9a** e **9b** · P4 = vale o livro: cultuar a mesma deidade conta como Anointed · P5 = abrir a Strike do sistema.

Texto original das perguntas:

- **P1 — Onde mora o catálogo do Hieromancer.**
  (a) *Recomendado:* no `eion-homebrew`, registrado pela API (E1). O Assistant
  continua sem saber que o Eion existe (D1), e outras classes homebrew poderão
  fazer o mesmo.
  (b) Dentro do Assistant, em `data/catalog/hieromancer.json`. Mais rápido,
  mas amarra o produto ao Eion.
- **P2 — Ordem.** Fazer a 9 antes da 6 (pendentes)? A 9 não depende da 6;
  só o Fulfill the Faith depende.
- **P3 — Tamanho da fase (R2).** E1–E9 numa fase só é muito. Proposta:
  **9a** = E1–E4 + E7–E8 + Anoint + Pronounce sem Destiny + as 3 reações
  manuais; **9b** = E5, E6, E9 (Destiny e Sustentar).
- **P4 — "Cultua a mesma deidade".** Comparar a deidade da ficha basta, ou
  só o efeito Anointed conta? (O livro diz que cultuar a deidade conta.)
- **P5 — Strike do Ruin.** Abrir a rolagem da Strike do sistema para o jogador
  clicar (respeita MAP e modificadores), ou rolar direto? Recomendo abrir.

## 5. Como testar
Cena com o Hieromancer (Herald), 3 aliados — um ungido, um ungido e imune à
Blessing, um não ungido — e 2 inimigos, um a 70 pés.
1. Blessing com 1 ação: o painel mostra os três aliados com estados
   *elegível / imune (falta X min) / não ungido*; aplica só no primeiro e na
   própria origem.
2. Tentar Pronounce de novo no mesmo turno: bloqueado com o motivo.
3. Malediction com 2 ações no inimigo perto + Destiny Faith no não ungido.
4. Avançar o turno sem Sustentar: os efeitos somem pelo sistema e as
   imunidades nascem (10 min nos aliados, 24 h no inimigo), per-origin.
5. Repetir sustentando: a duração renova, a Destiny repete, e no minuto 1 o
   botão some.
6. Tudo de novo no cliente do jogador (`research/TESTE_JOGADOR.js`).

## O que NÃO fazer
- Não escrever `if (slug === "pronounce")` ou nomes de Destiny no motor (R4).
- Não criar relógio nem contador de rodadas para o Sustentar (D4/R5).
- Não aplicar a imunidade no clique de Pronounce: ela nasce no **fim**.
- Não implementar os gatilhos automáticos das reações nem os feats de §2.2.

## HANDOFF — FASE 9a
```
- Data / agente: 2026-10-21 / Claude
- Status final: código pronto (1.5.0 + eion-homebrew 1.6.0), NÃO testado em mesa.
- O que foi feito: E1 (registro externo), E2 (filters + whens target-*), E3
  (maxTargets.formula; `all` já existia), E4 (rangeScaling), E7 (effect-end),
  E8 (basis turn); variantes genéricas; via `check`; campos effectTo,
  effectValueFrom, effectPerOrigin, effectExclusive; slug pelo nome para item
  homebrew. Catálogo gerado em eion-homebrew/data/trovador/ (pronounce com
  variantes blessing/malediction, anoint, zealot, harvest-of-dread,
  foretold-blow, distracting-sermon) e 3 cooldowns. Efeitos novos no pack:
  Anointed, Harvest of Dread (badge + TempHP), Distracting Sermon (off-guard).
  Pesquisa em research/11_hieromancer.md.
- O que ficou pendente: teste em mesa (roteiro em §5, passos 1, 2 e 4);
  FASE 9b (Destiny, Sustentar: E5, E6, E9); gatilhos automáticos das reações.
- Decisões tomadas (e por quê): P1–P5 em §4. "Um por turno" = efeito de
  duração 0 turn-end (o sistema mede o turno). A imunidade é pulada no clique e
  nasce no fim. Filtro de Anointed aceita a origem, o efeito Anointed dela e a
  mesma deidade (livro).
- Próximo agente deve saber: o pack world.eion-hieromancer precisa ser
  regerado pelo macro (138 docs) para as ações terem slug e os efeitos novos
  existirem. A Malediction aplicada por 2 Hieromancers no mesmo alvo é aceita
  (effectPerOrigin). `aplicarUuid` grava start.initiative do combatente atual:
  Pronounce fora do próprio turno (raro) venceria no turno errado.
```


## HANDOFF — FASE 9b
```
- Data / agente: 2026-10-21 / Claude (mesma sessão da 9a, a pedido do Will:
  "go to next phase, i'll test everything one time").
- Status final: código pronto, NÃO testado em mesa (9a e 9b serão testadas juntas).
- O que foi feito: E5 (core/Destinos.js: escolha da Destiny e do aliado por
  DialogV2), E6 (core/Sustentar.js + adapters/pf2e/instancias.js: instância nas
  flags do efeito, botão no rodapé, start reescrito pelo GM), E9 (passos apply,
  join, strike, note). Dez Destinies em dado: Ruin, Herald of Doom, Vision,
  Fated Bond, Faith, Discredit, Chains of Faith, Procession, Steadfast, Ward of
  Faith. Widened Malediction (2 alvos) entrou como scaling.
- Decisão do Will (2026-10-21): Pronounce dura até o FIM do seu próximo turno
  (padrão PF2e de Sustain). O texto antigo ("start of your next turn") tornava
  o Sustain impossível. Class Features .md, Foundry e Pathbuilder atualizados;
  o PDF da classe precisa ser regerado.
- O que ficou pendente: teste em mesa; gatilhos automáticos das reações;
  feats de §2.2 (Pass Judgment, Unified Litany, Damning Spell, Call to the Fold,
  Unbroken/Eternal Litany, Prophetic Voice, Final Judgment, Sweeping Ruin,
  Twofold Vision); Procession e Steadfast só escrevem no chat.
- Próximo agente deve saber: a Strike do Ruin só aparece se a deidade da
  ficha tiver `system.weapons` com o baseItem da arma. Rodar o macro (140 docs).
```
