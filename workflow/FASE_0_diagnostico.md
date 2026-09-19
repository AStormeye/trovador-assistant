# FASE 0 — Diagnóstico do ambiente e da ponte de tempo

## Antes de começar
Leia `PROGRESSO.md`, `00_CONTEXTO.md`, `01_ARQUITETURA.md` §6,
`research/00_api_pf2e.md` e `research/01_tempo_calendario.md`.

## Por que esta fase existe
Achado **A1**: o PF2e **já** decrementa todas as durações por `worldTime`, e
rodadas viram 6s via `CONFIG.time.roundTime`. Logo, o pedido 5 do Will
provavelmente já funciona — e o que está quebrado é outra coisa. Esta fase
descobre **o quê**, antes de escrever uma linha de motor.

## Ferramenta
O script `research/fase0-diagnostico.js` automatiza os passos 1–7 abaixo.
No mundo do Will, como GM: F12 → Console → colar o arquivo inteiro →
`await TA0.tudo()`. O relatório sai em Markdown e vai para a área de
transferência. Os testes **B** (calendário) e **D** (rodada de combate) exigem
ação humana e estão explicados na saída.

## Tarefas
1. No mundo do Will, rodar no console e registrar em `research/04_ambiente.md`:
   `game.version`, `game.release.generation`, `game.system.id`,
   `game.system.version`, lista de módulos ativos com versão.
2. Checar as settings: `game.pf2e.settings.automation.removeEffects`,
   `game.pf2e.settings.iwr`, `CONFIG.time.roundTime`.
3. Checar `game.time.calendar.days` — confirmar que o calendário de Eion
   (8 meses, 360 dias, semana de 10) está registrado e que as unidades saem certas.
4. **Teste da ponte:** anotar `game.time.worldTime`, avançar 10 minutos **pelo
   calendário do Will** (EionDayNight), anotar de novo. O `worldTime` mudou
   em 600? Se não, achamos a causa do pedido 5.
5. **Teste de rodada:** iniciar um combate, passar uma rodada, conferir que
   `worldTime` avançou 6s e que um efeito de 1 rodada expirou.
6. **Teste de efeito:** aplicar `Effect: Treat Wounds Immunity` num ator,
   avançar 1 hora, conferir que sumiu (ou ficou `expired`).
7. Anotar qual API pública o fork EionDayNight expõe
   (`window.EionDayNight` vs `window.PhilsDayNightCycle`) e se ele escreve em
   `core.time`.
8. Confirmar/ajustar o alvo de compatibilidade (A12) e registrar como **G1** se
   divergir.

## Entregáveis
- `research/04_ambiente.md` com todas as respostas.
- Veredito explícito sobre o pedido 5: **já funciona** / **precisa do shim** /
  **quebrado por outro motivo (qual)**.

## Critério de aceite
O próximo agente consegue dizer, lendo só `research/04_ambiente.md`, qual
versão alvo usar no `module.json` e se o shim de calendário entra no escopo.

## O que NÃO fazer
Nenhum código de módulo nesta fase. Só medir.

## HANDOFF — FASE 0
```
- Data / agente: 2026-09-18 / Claude (sessão com o Will)
- Status final: CONCLUÍDA

- O que foi feito:
  Coleta com research/fase0-diagnostico.js e reteste dirigido com
  research/fase0b-ponte-efeitos.js + um reteste manual de combate.
  Tudo transcrito em research/04_ambiente.md.

  Foundry 14.367 · PF2e 8.5.0 → alvo v14 (G1 NÃO disparado).
  removeExpiredEffects, iwr e roundTime=6: todos corretos.
  Party "Grupo Liga dos Lobos" ativa, token.distanceTo disponível, grid
  quadrado de 5 ft. socketlib instalado. Nenhum módulo concorrente instalado.

- Veredito sobre o pedido 5:
  O calendário do Will ESCREVE em core.time (avanço de 1 h moveu o worldTime em
  3600; cada rodada move 6 s). O SHIM DE CALENDÁRIO SAI DO ESCOPO.
  A causa real é A17, confirmada: com encontro ATIVO e iniciado, o PF2e pula o
  effectTracker.refresh() no updateWorldTime. Avanços de 600 s e 3600 s não
  removeram o efeito; só a passagem de turno removeu.
  Correção especificada na FASE 2, tarefa 3.

- O que ficou pendente:
  Nada que bloqueie. Dois itens de fundo: (a) reportar A17 ao repo do PF2e —
  decisão do Will; (b) a FASE 3 precisa de uma CENA DE TESTE montada de
  propósito, porque na cena atual todos os membros da party estão adjacentes
  (5 ft), o que não exercita diagonais nem reach 10.

- Decisões tomadas (e por quê):
  * compatibility = { minimum: "14", verified: "14" } — medido, não copiar o
    min 13 do Trovador Shapeshift.
  * calendarShim descartado — medido.
  * A correção de A17 é chamar o refresh DO SISTEMA com guarda
    |dt| <= CONFIG.time.roundTime, em vez de varrer e deletar efeitos na mão:
    usa a máquina do sistema, vale para todos os efeitos, e a guarda evita
    expirar uma rodada cedo na fronteira de turno.
  * Formatação de data SEMPRE pelo EionDayNight (A16): o calendário nativo
    deste mundo é "Simplified Gregorian" e mostraria 0118-06-12.

- Próximo agente deve saber:
  * O teste 2 do fase0b-ponte-efeitos.js é INVÁLIDO por construção
    (Combat.create() não amarra o encontro a uma cena; game.combat?.started fica
    false). Para testar qualquer coisa ligada a combate, inicie o encontro PELA
    INTERFACE.
  * game.combat devolve só o encontro ATIVO. O mundo tem um encontro
    iniciado-mas-inativo que NÃO dispara o bloqueio de A17.
  * O trovador-shapeshift está com o socketlib quebrado por falta de
    "socket": true no module.json. NÃO repetir esse erro na FASE 1.
  * O mundo tem módulos quebrados fazendo barulho no console
    (pf2e-quick-creature-builder, aoe-easy-resolve, monks-combat-marker).
    Não são nossos; ignore ao depurar.
```
