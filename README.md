# Trovador Assistant — pacote de trabalho

Módulo de Foundry VTT (Pathfinder 2e) para **agilizar habilidades, magias e
atividades usadas em si mesmo ou em aliados**: quem está no alcance, quem está
imune, pop-up de resolução, aplicação do efeito e da imunidade, e atividades de
exploração que só concluem quando o relógio avança.

Marca: **O Trovador**. Irmão do [Trovador Shapeshift](../Trovador%20-%20Shapeshift%20Mod).

## Instalar

No Foundry, **Add-on Modules → Install Module**, e cole:

```
https://github.com/AStormeye/trovador-assistant/releases/latest/download/module.json
```

A URL é permanente e sempre aponta para a última versão, então serve para
instalar e para atualizar. Requer **Foundry v14** e o sistema **Pathfinder 2e**;
o `socketlib` é recomendado, porque é ele que deixa um jogador aplicar efeito na
ficha de um aliado que não é dele. Para publicar uma versão nova, ver
`PUBLICAR.md`.

## Por onde começar

| Arquivo | O que é |
|---|---|
| `00_CONTEXTO.md` | **Fonte de verdade.** Objetivo, decisões D1–D10, achados da pesquisa, gates. |
| `01_ARQUITETURA.md` | Como o módulo é construído: camadas, `ActionSpec`, cada subsistema. |
| `02_WORKFLOW_AGENTES.md` | Protocolo para desenvolver em sessões independentes. |
| `PROGRESSO.md` | Estado das fases. **Leia primeiro em toda sessão.** |
| `workflow/FASE_*.md` | Uma fase por sessão, com escopo, critério de aceite e handoff. |
| `research/*.md` | Pesquisa consolidada: API do PF2e, tempo/calendário, regras, mercado. |
| `module/` | O módulo em si. |

## Os seis pedidos originais → onde vivem

| Pedido | Subsistema | Fase |
|---|---|---|
| 1. Alvos no alcance + avisar imunidade | `TargetResolver` | 3 |
| 2. Pop-up de resolução | `AssistDialog` | 5 |
| 3. Aplicar efeito + imunidade | `ResolutionEngine` + `CooldownRegistry` | 4–5 |
| 4. Shield Block dispara imunidade | `reactions.js` (adaptador PF2e) | 4 |
| 5. Minutos e turnos reduzem duração | `TimeService` + `Diagnostics` | 0 e 2 |
| 6. Ações de 10 min suspensas | `PendingQueue` + `PendingPanel` | 6 |
| "não se limitar a isso" | catálogo declarativo (`ActionSpec`) | 5–7 |
