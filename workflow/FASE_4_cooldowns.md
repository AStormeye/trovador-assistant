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

## HANDOFF — FASE 4
```
- Data / agente:
- Status final:
- O que foi feito:
- O que ficou pendente:
- Decisões tomadas (e por quê):
- Próximo agente deve saber:
```
