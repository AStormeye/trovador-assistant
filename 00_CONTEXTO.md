# 00 — Contexto e Decisões (fonte de verdade)

> **Regra:** este arquivo é a fonte de verdade do projeto. Nenhum agente altera
> as **decisões** abaixo por conta própria. Se a implementação sugerir mudar uma
> decisão, o agente **para**, registra a proposta em `PROGRESSO.md` (seção
> "Bloqueios / decisões pendentes") e aguarda o Will.

## 1. Objetivo

Um módulo de Foundry VTT que **agiliza a resolução de habilidades, magias e
atividades do Pathfinder 2e que um personagem usa em si mesmo ou em aliados** —
da escolha do alvo até a aplicação do efeito, da imunidade resultante e da
passagem de tempo que a atividade consome.

O que o Will pediu explicitamente (2026-09-18):

1. Checar quais membros da party podem ser alvo da magia/habilidade **dentro do
   alcance** do token, e informar quando estão **imunes**.
2. Abrir a **janela pop-up** para resolver o efeito.
3. **Aplicar o efeito** no alvo e, havendo consequência, aplicar também o
   **efeito de imunidade**.
4. **Shield**: quando usado para bloquear (Shield Block), disparar a imunidade
   automaticamente.
5. Fazer os **minutos do calendário** e os **turnos de combate** efetivamente
   reduzirem as durações.
6. Ações de exploração de 10 minutos (Refocus, Treat Wounds, …) ficarem
   **suspensas** até o Will adiantar o relógio em 10 minutos.

E a diretriz geral: *"este módulo visa automatizar e agilizar PF2e no Foundry o
máximo possível e não deve se limitar às interações mencionadas"* — por isso a
arquitetura é **dirigida por catálogo declarativo** (ver D6), não por casos
codificados um a um.

## 2. Decisões tomadas (2026-09-18, com o Will)

| # | Tema | Decisão |
|---|------|---------|
| D1 | **Sobreposição com outros módulos** | **Módulo autossuficiente.** Não depende de PF2e Toolbelt, Workbench, pf2e-automations nem de qualquer outro. Detecta conflitos conhecidos e avisa/desliga o que duplicaria. |
| D2 | **Extensibilidade de sistema** | **Núcleo agnóstico + adaptador PF2e**, mesmo padrão do Trovador Shapeshift. Nada de `game.system.id === "pf2e"` fora de `adapters/pf2e/`. |
| D3 | **Base de tempo** | **Camada agnóstica de tempo** (`TimeService`) sobre `game.time.worldTime`, com adaptadores opcionais de *apresentação* para EionDayNight, Seasons & Stars e Simple Calendar. O relógio canônico é sempre `game.time.worldTime`; nenhum relógio paralelo. |
| D4 | **Motor de duração** | **Não construir motor próprio de duração.** O sistema PF2e já expira efeitos a partir do `worldTime` (ver A1). O módulo **diagnostica e corrige a ponte** com o calendário; não reimplementa o `EffectTracker`. |
| D5 | **Nome/namespace** | Module id: `trovador-assistant`. Título: "Trovador Assistant". Namespace de flags: `trovador-assistant`. Pasta do pacote: `D:\William\OEM\5 - Impérios Despedaçados\Trovador - Assistant Module`. **Confirmado pelo Will em 2026-09-18 — congelado.** |
| D6 | **Catálogo declarativo** | Toda ação/magia automatizada é **dado**, não código: entradas JSON em `module/data/catalog/*.json` descrevendo alvo, alcance, tempo, resolução, efeitos e cooldowns. Adicionar uma habilidade nova = escrever JSON, não mexer no motor. |
| D7 | **Quem escreve no banco** | Toda mutação passa pelo **GM eleito** (`game.users.activeGM === game.user`, ou `actor.primaryUpdater`, que é o idioma do próprio PF2e), roteada por **socketlib**. |
| D8 | **Licença / distribuição** | `All Rights Reserved — O Trovador`; distribuição por GitHub Releases, como o Shapeshift. Repo alvo: `AStormeye/trovador-assistant`. |
| D9 | **Idioma** | Código e comentários em português; strings de UI em `pt-BR` **e** `en` desde a FASE 1. |
| D10 | **Modo de suspensão** | A ação de 10 min é **declarada agora e resolvida quando o tempo avança** (modo *pendente*). O modo alternativo ("resolver já e avançar o relógio automaticamente") existe como **setting opcional**, desligado por padrão. |

## 3. Achados da pesquisa (2026-09-18) — leia antes de discordar de D4

- **A1 — O PF2e já decrementa TUDO por `worldTime`.** `calculateRemainingDuration`
  (`src/module/item/abstract-effect/helpers.ts`) faz
  `remaining = start.value + duração_em_segundos - game.time.worldTime`.
  Rodadas viram segundos porque `CONFIG.time.roundTime = 6` faz o núcleo do
  Foundry avançar o relógio 6s por rodada. **Não existe contador de rodadas
  separado.** `start.initiative` só entra no desempate quando `remaining === 0`.
  → **Consequência:** o pedido 5 do Will provavelmente **já funciona**, e o que
  está quebrado é a ponte com o calendário. A FASE 0 é diagnóstico, não
  construção. Ver `research/01_tempo_calendario.md`.
- **A2 — `updateWorldTime` fora de combate** dispara
  `game.pf2e.effectTracker.refresh({resetItemData:true})`; **dentro de combate**
  quem chama o refresh é `EncounterPF2e#_onUpdate` a cada mudança de turno. A
  remoção efetiva depende da setting `pf2e.automation.removeExpiredEffects`.
- **A3 — A imunidade de Treat Wounds é GLOBAL, não por curandeiro.** Texto
  oficial: *"The target is then temporarily immune to Treat Wounds actions for 1
  hour"* — genérico. Só vira **por curandeiro** (e cai para 10 min) quando o
  curandeiro tem **Continual Recovery**. Já **Battle Medicine** é explicitamente
  possessivo (*"immune to **your** Battle Medicine for 1 day"*) e **Godless
  Healing** no paciente reduz essa imunidade para 1 hora. O modelo de dados
  precisa suportar os dois escopos ao mesmo tempo.
- **A4 — A janela da imunidade de Treat Wounds sobrepõe o tratamento.** Ela
  começa no **início** dos 10 minutos, não no fim ("once per hour, not once per
  70 minutes"). O carimbo de início é o `worldTime` do começo da atividade.
- **A5 — O cooldown do Shield é CONDICIONAL, e ele RECARREGA.** 10 minutos **se e
  somente se** o Shield Block foi usado; se o cantrip só expirar, não há cooldown
  nenhum (muita automação erra isso). E os 10 minutos são a **recarga**: passados
  10 minutos de tempo de mundo, o `Effect: Shield Immunity` tem de **sumir do
  ator** e o cantrip volta a ser lançável. A expiração é do `EffectTracker` do
  sistema, mas ela só **remove** o item se a setting
  `pf2e.automation.removeExpiredEffects` estiver ligada — senão o efeito fica no
  ator marcado como `expired`, o que confunde o jogador. Por isso o módulo (a)
  checa `!e.isExpired`, nunca só a presença do efeito, e (b) o Diagnostics exige
  essa setting ligada.
- **A6 — Os efeitos de imunidade já existem no compêndio do sistema**, prontos
  para aplicar (o sistema **não** os aplica sozinho):
  | Efeito | UUID |
  |---|---|
  | Effect: Treat Wounds Immunity (1 hora) | `Compendium.pf2e.feat-effects.Item.Lb4q2bBAgxamtix5` |
  | Effect: Battle Medicine Immunity (1 dia) | `Compendium.pf2e.feat-effects.Item.2XEYQNZTCGpdkyR6` |
  | Effect: Shield Immunity (10 min) | `Compendium.pf2e.spell-effects.Item.QF6RDlCoTvkVHRo4` |
  | Spell Effect: Shield (1 rodada) | `Compendium.pf2e.spell-effects.Item.Jemq5UknGdMO7b73` |
  | Effect: Raise a Shield (1 rodada) | `Compendium.pf2e.equipment-effects.Item.2YgXoHvJfrDHucMr` |
- **A7 — A lacuna é oficial e confirmada.** O pedido de aplicar imunidade de
  Treat Wounds/Battle Medicine automaticamente foi aberto no repo do sistema
  (issue **#6290**) e **fechado como "not planned"**. O `xdy-pf2e-workbench`
  atual (v7.7.5, verificado por clone) **não** implementa isso.
- **A8 — Ninguém conta tempo de exploração.** `pf2e-exploration-effects` e
  `pf2e-exploration-activities` só colocam marcadores; nenhum avança relógio nem
  encadeia imunidade. O pedido 6 do Will é território virgem.
- **A9 — Concorrente mais próximo: `pf2e-automations` (reyzor1991).** Cobre
  Battle Medicine, Demoralize e imunidades de aura, mas é focado em combate; não
  valida alcance, não gerencia tempo de exploração, não faz Refocus.
  `pf2e-action-support` (arquivado em nov/2024) fazia quase tudo disso e seu
  `ACTIONS.md` é um catálogo pronto do que automatizar — **referência, não
  dependência** (D1).
- **A10 — Medição de alcance tem helper próprio no PF2e.** `token.distanceTo(alvo,
  {reach})` usa `measureDistanceCuboid`, que implementa 5/10/5 via
  `floor(diagonais * 1.5)` e a exceção *"10-foot reach alcança 2 quadrados na
  diagonal"*. Espelhar isso; **não** usar `canvas.grid.measurePath` direto, ou o
  módulo diverge do sistema.
- **A11 — `Range: touch` NÃO é "adjacente".** É o **reach desarmado** do
  conjurador (5 ft para a maioria; mais para criaturas grandes). E *"you don't
  count as your own ally"* — magias que dizem "allies" não incluem o conjurador.
- **A15 — FASE 0 medida em 2026-09-18 (ver `research/04_ambiente.md`).**
  Foundry **14.367**, PF2e **8.5.0** → `compatibility: { minimum: "14",
  verified: "14" }`, e **não** v13 como o Shapeshift. As três settings críticas
  estão ligadas. **O calendário do Will ESCREVE em `core.time`**: avançar 1 hora
  moveu o `worldTime` em 3600 e cada rodada de combate move 6s — logo o **shim de
  calendário sai do escopo**. socketlib já instalado; nenhum módulo concorrente
  instalado.
- **A16 — O calendário NATIVO é "Simplified Gregorian", não o de Eion.** O fork
  mantém o calendário de Eion por fora e usa o `worldTime` só como contador de
  segundos. As unidades (60/60/24) servem, mas **`game.time.calendar.format()`
  mostraria `0118-06-12`** — então a cascata de formatação do `TimeService` tem
  de priorizar `window.EionDayNight` e só cair no nativo se nenhum calendário
  estiver ativo.
- **A17 — CONFIRMADO (reteste manual, 2026-09-18): o PF2e não expira efeitos por
  tempo enquanto há um encontro ATIVO e iniciado.** É esta a causa do pedido 5.
  ```js
  Hooks.on("updateWorldTime", async (_total, diff) => {
    if (!game.combat?.started) game.pf2e.effectTracker.refresh({ resetItemData: true });
  ```
  Com combate iniciado pela interface, avanços de 600s e 3600s **não** removeram
  o `Effect: Treat Wounds Immunity`; só a passagem de turno removeu (é ela que
  chama `EncounterPF2e#_onUpdate` → `refresh()`). Lacuna do sistema, não do
  calendário nem do mundo do Will. Nuance: `game.combat` devolve só o encontro
  **ativo** — um encontro iniciado mas inativo não dispara o bloqueio.
  **Correção adotada:** chamar `game.pf2e.effectTracker.refresh({ resetItemData:
  true })` quando `game.combat?.started` **e**
  `Math.abs(dt) > CONFIG.time.roundTime`. A guarda do `roundTime` é essencial:
  na fronteira exata (`remaining === 0`) a expiração depende da iniciativa do
  turno corrente, e é por isso que o sistema pula o refresh de propósito — um
  avanço de rodada não deve ser tocado; saltos de minutos ou horas, sim. Setting
  `refreshEffectsDuringCombat`. Evidência em `research/04_ambiente.md`.
- **A12 — Versões.** PF2e **8.5.1** declara `minimum 14.361 / verified 14.367` —
  a linha 8.x é **Foundry v14**. O Shapeshift assumiu `min 13 / verified 14`.
  A FASE 0 confirma o que roda no servidor do Will antes de congelar o
  `module.json`.
- **A13 — Hooks próprios do PF2e (lista completa):** `pf2e.systemReady`,
  `pf2e.startTurn`, `pf2e.endTurn`, `pf2e.damageRoll`, `pf2e.preReroll`,
  `pf2e.reroll`, `pf2e.restForTheNight`. **Armadilha:** `startTurn`/`endTurn` só
  rodam no cliente do GM designado e não disparam sem GM conectado — para reagir
  em todos os clientes, use `combatTurnChange` do núcleo.
- **A14 — Simple Calendar está morto** (última release v2.4.18, maio/2024, sem
  v13/v14) e **Times Up não terá v14**. Não criar dependência dura em nenhum dos
  dois. Seasons & Stars é o sucessor ativo; o fork do Will (EionDayNight) e o
  PDNC original escrevem em `game.time.worldTime`, então ouvir `updateWorldTime`
  cobre os três.

## 4. Fora de escopo (v1)

- Automação de ataques, dano, saves e crítico (o sistema e o Workbench já cobrem).
- Turnos/economia de ação, dano persistente, Dying/Wounded.
- Animações (Automated Animations resolve).
- Outros sistemas além do PF2e — o adaptador dnd5e é **stub** só para provar o
  contrato (D2).

## 5. Gates que exigem confirmação do Will (parar e perguntar)

- **G1** — versões reais de Foundry/PF2e divergirem de A12 a ponto de mudar API.
- **G2** — adotar dependência externa (socketlib é a única prevista; D7).
- **G3** — definir o **recorte do catálogo do MVP** (quais habilidades entram).
- **G4** — qualquer mudança no comportamento de regra (ex.: tratar a imunidade
  de Treat Wounds como per-curandeiro por preferência de mesa, contra A3).
- **G5** — mexer em qualquer coisa fora da pasta do módulo no servidor do Will.
