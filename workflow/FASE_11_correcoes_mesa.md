# FASE 11 — Correções da mesa de 2026-10-22

Pedidos do Will depois do teste e da sessão (achados em `research/13_achados_sessao_2026-10-22.md`).

## Feito (2026-10-23)
| Pedido | Solução | Onde |
|---|---|---|
| Pronounce pela ficha abre a caixa de escolhas | `promptOnUse: true` no ActionSpec: usar a ação na ficha → variante (◆/◆◆, Blessing/Malediction) → alvos (automáticos quando dá; lista com motivo quando não) → Destiny → aplica sem repostar o card | `apps/QuickUse.js`, `resolve.js` (`semVia`, `usoPeloAssistente`) |
| Pop-up de Sustentar no início do turno | `combatTurnChange` (todos os clientes) → no cliente do dono: uma linha por instância (1 ação, repete Destiny); `sustain.free` (Unbroken Litany: grátis, sem Destiny); `sustain.all` (Eternal Litany: sustentar uma sustenta todas). O não sustentado acaba no fim do turno pelo sistema e a imunidade nasce pelo vigia | `apps/SustainPrompt.js`, `core/Sustentar.js` |
| Blessing em dobro no Hieromancer | `porOrigem` passa a tratar efeito SEM origem como o mesmo | `effects.js` |

Lado do Eion (eion-homebrew 1.7.0 + gerador):
| Pedido | Solução |
|---|---|
| Talentos de Mandato bloqueados no Pathbuilder | `reqSpecials` do Mandato removido (o Pathbuilder não reconhece a opção filha); pré-requisito só no texto |
| Spiritwire criou uma conjuração inteira para 1 magia | uma entrada inata POR TRADIÇÃO compartilhada (reaproveita a que já existir); migração automática no `ready` |
| Spirit Edge deveria puxar o ataque | Spirit Edge e Dread Edge: ao conjurar, efeito no conjurador + seletor de Strike; Dread Edge aplica frightened no acerto; o efeito sai depois do dano |

## Revisão de nomes e oferta do par montado (2026-10-23, 2ª rodada)
- `rotulo()`: rótulo por extenso (sem cara de chave i18n) vale ele mesmo — o "haste" minúsculo.
- pt-BR: nomes de ações e recargas agora em inglês (termos de jogo), interface em português.
- Recargas ganharam `short` (nome da ação) separado de `label` (nome do efeito).
- `mounted.js`: oferta de salvaguarda marcada (`trovador-assistant:par-montado`), uma vez por mensagem, um cliente só.

## Fica anotado
- Haste resolveu pela via "item" (a via "spell" não respondeu): conferir se a conjuração espontânea gasta o espaço de magia.
- Erros de terceiros: Quick Creature Builder, Arm's Reach, Summons Assistant, Token Tooltips.

## HANDOFF — FASE 11
```
- Data / agente: 2026-10-23 / Claude
- Status final: código pronto (Assistant 1.6.0, eion-homebrew 1.7.0), NÃO testado em mesa.
- Próximo agente deve saber: o pack do Hieromancer agora tem 142 docs (efeitos de Spirit/Dread Edge).
```
