# 11 — Hieromancer (FASE 9): o que o PF2e 8.6.1 já faz

Conferido no código do sistema (`systems/pf2e/pf2e.mjs`, 8.6.1) na mesa do Will,
2026-10-21.

## 1. Sustain nativo para efeitos? **Não.**
`system.duration.sustained` existe no schema do efeito, mas é só um booleano de
apresentação: nenhum código do sistema estende a duração de um efeito por
Sustain. A única lógica de "sustained" é a migração 913 do texto de duração das
MAGIAS. Conclusão: a E6 (9b) precisa ser nossa, e o jeito R5 de fazê-la é
reescrever `system.start` do efeito existente, deixando a expiração com o
sistema.

## 2. Quem decide o "até o início do seu próximo turno"
`calculateRemainingDuration` (efeito com `expiry: "turn-start"`):

```js
atTurnStart = () => t === i && r.actor === (e.origin ?? o)
//            t = system.start.initiative   i = iniciativa do combatente atual
//            e.origin = ator de system.context.origin.actor
```

O efeito vence no início do turno **da origem**, não do portador, desde que
`system.context.origin.actor` esteja preenchido e `start.initiative` seja a
iniciativa da origem. `aplicarUuid` já grava as duas coisas (a iniciativa é a
do combatente atual, que é a origem quando ela age no próprio turno). Nada a
construir: a Blessing aplicada em 3 aliados acaba no turno do Hieromancer.

Para Sustentar (9b): `start = { value: worldTime, initiative: iniciativa da
origem }` empurra o fim para o próximo início de turno da origem.

## 3. Fim do efeito
A setting `pf2e.automation.removeExpiredEffects` está **ligada** na mesa: o
efeito vencido é APAGADO, e `deleteItem` dispara. Com ela desligada, o efeito
fica no ator com `isExpired = true` e nada dispara. A E7 ouve os dois: o
`deleteItem` e uma varredura dos efeitos vigiados quando o tempo ou o turno
andam.

## 4. "Um por turno" sem relógio nosso
Efeito com `duration { value: 0, unit: "rounds", expiry: "turn-end" }`: em
combate, `c = 0` e `expired = i < t`, ou seja, vence assim que o combatente
atual deixa de ser quem o criou. É o próprio sistema medindo o turno (R5).
