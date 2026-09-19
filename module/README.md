# Trovador Assistant

Módulo de Foundry VTT para **Pathfinder 2e** que agiliza habilidades, magias e
atividades que os personagens usam em si mesmos ou em aliados: quem está no
alcance, quem está imune, o pop-up de resolução, a aplicação do efeito e da
imunidade, e as atividades de exploração que só concluem quando o relógio avança.

**Estado: 0.1.0 — scaffold.** O módulo carrega e se configura, mas ainda não
automatiza nada. Veja o `CHANGELOG.md`.

## Requisitos

- Foundry VTT **v14**
- Sistema **Pathfinder Second Edition 8.x**
- [socketlib](https://foundryvtt.com/packages/socketlib) — opcional, mas
  recomendado: é o que permite a um jogador aplicar um efeito num aliado sem ter
  permissão de update naquele ator.

Duas settings do próprio sistema precisam estar **ligadas**, e o módulo avisa no
console se não estiverem: *Remove Expired Effects* e *Automate Immunities,
Weaknesses and Resistances (IWR)*.

## O que ele vai fazer

| Pedido | Subsistema |
|---|---|
| Alvos no alcance, com aviso de imunidade | `TargetResolver` |
| Pop-up de resolução | `AssistDialog` |
| Aplicar efeito e imunidade | `ResolutionEngine` + `CooldownRegistry` |
| Shield Block dispara a recarga de 10 min | adaptador PF2e |
| Minutos e turnos consumindo durações | `TimeService` |
| Ações de 10 min suspensas até o relógio avançar | `PendingQueue` |

Cada habilidade automatizada é **dado, não código**: uma entrada JSON em
`data/catalog/` descreve alvo, alcance, tempo, resolução, efeitos e cooldown.
Adicionar uma magia nova não encosta no motor.

## Instalação

Manifest: `https://github.com/AStormeye/trovador-assistant/releases/latest/download/module.json`

## Licença

All Rights Reserved — O Trovador. Veja `LICENSE`.
