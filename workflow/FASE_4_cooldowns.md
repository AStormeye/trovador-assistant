# FASE 4 — CooldownRegistry + Shield Block (pedidos 3 e 4)

## Antes de começar
`01_ARQUITETURA.md` §4 e §9 · `research/00_api_pf2e.md` §2 e §5 ·
`research/02_regras_pf2e.md` §1–6.

## Objetivo
Aplicar, consultar e expirar imunidades e cooldowns — **usando o EffectTracker do
sistema como motor** (R5), com escopo global vs per-origin correto (A3).

## Tarefas
1. `core/CooldownRegistry.js` com o modelo de 5 formas
   (`worldTime` global / `worldTime` per-origin / `event` / `daily`).
2. `adapters/pf2e/effects.js`:
   - `applyEffect(target, uuid, context)` montando `system.context` completo e
     `system.start.value = activityStart` (**A4**);
   - `findCooldownEffect(actor, spec, origin)` comparando `e.sourceId` e, para
     per-origin, `e.system.context?.origin.actor`;
   - checar `actor.isImmuneTo()` **antes**, para poder explicar na UI.
3. Cooldowns sem efeito de compêndio → flags absolutas
   `actor.flags["trovador-assistant"].cooldowns[]` com `{startedAt, endsAt}`.
4. ~~Varredura de segurança~~ — **não existe mais.** A FASE 0 confirmou A17 e a
   FASE 2 resolveu com `refreshEffectsDuringCombat`, chamando o
   `effectTracker.refresh()` do próprio sistema. Não varra nem delete efeitos na
   mão. A regra que sobra: a checagem de cooldown consulta sempre
   `!e.isExpired`, nunca a mera presença do efeito.
5. Ligar o status `immune` do `TargetResolver` (stub da FASE 3) com o motivo
   formatado: *"Imune a Treat Wounds até 14:20 (faltam 43 min)"*, usando
   `TimeService.format`.
6. **Shield Block (pedido 4)** em `adapters/pf2e/reactions.js`, com os três
   detectores em cascata de §9: uso da reação → queda de
   `system.attributes.shield.hp` com `Spell Effect: Shield` ativo → botão manual.
   Ao detectar: remover o Spell Effect e aplicar `Effect: Shield Immunity`
   (10 min) **na origem**. Cantrip que só expira → **nada** (A5).
7. Aplicar os feats que mudam escopo/duração via `overrides` do `ActionSpec`
   (Continual Recovery, Godless Healing), resolvidos por roll options.

## Como testar
- Treat Wounds em A pelo curandeiro X → curandeiro **Y também fica bloqueado**
  (global). Com Continual Recovery em X → só X bloqueia, por 10 min.
- Battle Medicine de X em A → Y pode usar a dele imediatamente; X só em 24 h.
- Shield: lançar e deixar expirar → **sem** cooldown. Lançar e bloquear →
  cooldown de 10 min. Avançar 10 min no calendário → o `Effect: Shield Immunity`
  **desaparece do ator** e o cantrip volta a ser lançável. Repetir o teste com
  `pf2e.automation.removeExpiredEffects` **desligada**: o módulo ainda deve
  liberar o cantrip (via `!e.isExpired`) e a varredura de segurança deve limpar
  o efeito.

## Análise de consistência (§4.1) — feita antes de codar

- **Resíduo encontrado (corrigido aqui em texto, não em código):** o "Como
  testar" acima ainda manda conferir que *"a varredura de segurança deve limpar
  o efeito"*, mas a tarefa 4 desta mesma fase diz que a varredura **não existe
  mais** — foi substituída pelo `refreshEffectsDuringCombat` da FASE 2. Vale a
  tarefa 4. O teste correto é: com `removeExpiredEffects` desligada, o efeito
  vencido **continua pendurado no ator** (é o comportamento do sistema, e o
  módulo não o apaga), mas o módulo **ainda libera a ação**, porque toda consulta
  pergunta `!e.isExpired` e não a mera presença.
- **Lacuna encontrada:** nenhum documento especificava onde o painel abre. Foi
  ao Will, e ele respondeu: ficha, HUD do token e um painel do Mestre no menu à
  esquerda com os tokens que não estão sob ownership de jogador. Implementado
  nesta fase (adiantando a casca do AssistDialog, que era da FASE 5, a pedido
  dele — *"já o definitivo"*).
- **Ambiguidade:** `appliesTo` só aparecia em `cooldowns.json`, sem definição em
  `01_ARQUITETURA.md`. Congelado assim: `"origin"` = o efeito mora em quem age
  (Escudo); ausente = mora no alvo (as duas imunidades de cura).
- Nenhuma contradição com D1–D10.

## Checklist de requisitos (§4.2)

- [x] **"imunidade global vs por curandeiro"** é verificável sem abrir o código:
      dois curandeiros, um paciente, e a pergunta "o segundo também está
      bloqueado?". `TA4.escopo()` imprime a tabela com o esperado ao lado.
- [x] **O critério cobre o caso de falha**, não só o feliz: a Medicina de
      Batalha tem de deixar o segundo curandeiro LIVRE. Um motor que bloqueasse
      tudo passaria no teste do Tratar Ferimentos e falharia neste.
- [x] **"o Escudo que só expira não gera recarga"** é um requisito negativo
      explícito, e está escrito como teste.
- [ ] **"o tempo reduz de verdade" dentro de um encontro** — o critério existe
      (adiantar 1 h com combate aberto), mas depende do A17, que é da FASE 2.
      Não é caso-limite desta fase; fica como reteste de regressão.
- [ ] **Caso-limite conhecido e NÃO coberto pelo critério:** um cooldown
      `anchor: "activity-start"` aplicado com `inicioEm` no passado. A FASE 6,
      que suspende os 10 minutos do Tratar Ferimentos, é quem vai exercitar isso
      de verdade; hoje o painel sempre passa `agora`.

## HANDOFF — FASE 4
```
- Data / agente: 2026-09-24 / Claude (sessão Will)
- Status final: CÓDIGO PRONTO, 0.4.0 empacotada, TESTE EM MESA PENDENTE.

- O que foi feito:
  · core/condicoes.js — avaliação de `when` (proficiency:, feat:, target-feat:,
    reaction:, roll option) e `aplicarOverrides` (o último override que casa vence).
  · core/CooldownRegistry.js — as cinco formas num modelo só; consultar/aplicar/
    limpar/panorama; toda escrita via SocketBridge para o GM eleito (R7).
  · adapters/pf2e/effects.js — procurar/aplicar/limpar cooldown usando o efeito
    de compêndio como verdade, com `system.context.origin` para o escopo
    per-origin e `system.start.value` para a âncora no início da atividade (A4).
  · adapters/pf2e/reactions.js — Shield Block: vigia a queda de HP do escudo com
    o cantrip ativo, encerra o cantrip, aplica a recarga. Botão manual no painel
    como garantia.
  · adapters/pf2e/actions.js — `possuiAcao`, só para a etiqueta "na ficha".
  · data/cooldowns.json, data/catalog/{medicine,defense}.json — dados, não código.
  · apps/AssistPanel.js — o painel definitivo (catálogo à esquerda, alvos à
    direita com o motivo escrito, imunidades em vigor, rodapé de ações).
  · apps/GMTokenPanel.js — a lista de tokens sem dono de jogador.
  · apps/entrypoints.js — ficha, HUD do token, controles do Mestre.
  · testes/i18n.test.mjs — paridade pt-BR/en e chaves órfãs.
  · research/fase4-teste-cooldowns.js — o roteiro TA4.

- O que ficou pendente:
  · TESTE EM MESA da 0.4.0 — nada aqui foi exercitado dentro do Foundry.
  · A detecção AUTOMÁTICA do Shield Block é heurística (queda de HP do escudo
    com o cantrip ativo). Se o PF2e 8.5 passar a emitir um gancho próprio para a
    reação, troque por ele.
  · O botão "Resolver" está desabilitado — FASE 5.
  · A injeção do botão na ficha é feita no DOM (`.window-header`), porque o
    gancho de header controls do ApplicationV2 é nomeado pela classe da janela.
    Se o PF2e mudar o cabeçalho, é aqui que quebra.

- Decisões tomadas (e por quê):
  · O painel abre em TRÊS lugares, por pedido explícito do Will, e a casca é a
    definitiva (não um painel de teste descartável).
  · A seleção de alvos já vem marcada nos elegíveis até o teto: poupa o clique
    no caso de um alvo só sem tirar a escolha de quem tem Ward Medic.
  · Ao estourar o teto de alvos, o mais antigo sai em vez de o clique ser
    recusado em silêncio.
  · `hasAction` responde só à etiqueta "na ficha" e NÃO bloqueia nada: Tratar
    Ferimentos é ação básica e pode não existir como item na ficha.

- Próximo agente deve saber:
  · A FASE 5 substitui `adapters/pf2e/actions.js` por um `matchAction` de
    verdade e liga o botão "Resolver"; o painel não precisa ser reescrito, só o
    rodapé e um bloco `resolution` no ActionSpec.
  · `node testes/i18n.test.mjs` roda em 1 s e já pegou duas chaves faltando.
    Rode antes de qualquer handoff.
```
