# 03 — O que já existe (e onde está a lacuna)

Levantamento 2026-09-18. D1 diz que o módulo é **autossuficiente**; isto aqui é
referência de design e mapa de conflitos, não lista de dependências.

| Módulo | O que faz de relevante | Lacuna |
|---|---|---|
| **PF2e Toolbelt** (reonZ) — ~24 ferramentas independentes, ligáveis uma a uma | **Target Helper**: linhas de alvos no card de chat, saves inline, aplicar dano; Template Helper seleciona todos na área. **Auto Cover**: 4 algoritmos de traçado (center-to-center, center-to-spread, center-to-corners, corners-to-center) — a geometria mais próxima de line of effect que existe | não valida **alcance** antes de aplicar efeito; não gerencia imunidade temporal; não avança tempo; Target Helper é reativo (pós-rolagem) |
| **xdy's PF2e Workbench** | Dying/Wounded, redução de Frightened/Stunned, dano persistente, **sistema de auras**, Basic Action Macros, Hero Point Handler | **não** implementa Treat Wounds Immunity (verificado por clone, v7.7.5); sem gestão de alvos, sem exploração, sem tempo |
| **pf2e-action-support** (reyzor) — **arquivado nov/2024** | Fazia quase tudo: aplicar efeitos por resultado da rolagem, expirar efeitos, **tratamento específico de Treat Wounds e Battle Medicine**, Lay on Hands, Soothe, Shield, Bless, Heroism… | morto (Foundry 10–11). Seu `ACTIONS.md` é um **catálogo pronto** do que automatizar |
| **pf2e-automations** (reyzor) — sucessor ativo | 50+ ações, 150+ feats, 200+ magias, imunidades de aura, Battle Medicine, Demoralize. **Concorrente mais direto** | foco em combate; sem validação de alcance/line of effect; sem tempo de exploração; sem Refocus |
| **pf2e-exploration-effects** (silvative) | efeitos-marcadores de atividade de exploração | declara **"no automation"**; exclui de propósito atividades que param a viagem, como Treat Wounds |
| **pf2e-exploration-activities** (IcyLemon) | dropdown para o jogador declarar a atividade | **abandonado** (~3,5 anos, Foundry 10); **não conta tempo** |
| **PF2e Dailies** (reonZ) | automatiza as daily preparations | não cobre blocos de 10 min nem imunidades |
| **Sistema PF2e** | motor de duração completo por `worldTime`; macro de Treat Wounds com DC/bônus | a macro **não aplica imunidade**, e o pedido foi **fechado como "not planned"** (issue #6290) |

## As lacunas que o Trovador Assistant preenche

1. **Imunidade temporal de cura** — Treat Wounds (1 h global), Continual Recovery
   (10 min per-origin), Battle Medicine (1 dia per-origin), Godless Healing (1 h).
   Oficialmente recusado pelo sistema (#6290).
2. **Cooldown condicional do Shield** — só se Shield Block foi usado.
3. **O bloco de 10 minutos como unidade de jogo** — declarar, suspender, avançar
   o relógio, encadear a expiração das imunidades. **Ninguém faz isso.**
4. **Validação de alcance/alvo antes de aplicar** — touch = reach desarmado,
   exceção diagonal do reach 10, "you don't count as your own ally", willing,
   line of effect ≠ line of sight.
5. **Ward Medic multi-alvo** — 2/4/8 alvos com uma rolagem só.
6. **Cooldowns por evento** — "até o próximo save".

## Aproveitar sem reinventar (referência, não dependência)
Arquitetura modular por ferramenta do **Toolbelt** · geometria de traçado do
**Auto Cover** · catálogo do `ACTIONS.md` do **pf2e-action-support** · sistema de
auras do **Workbench** · e, acima de tudo, o **motor nativo de duração do PF2e**
(R5: não construa um paralelo).

## Links
https://github.com/reonZ/pf2e-toolbelt · https://github.com/xdy/xdy-pf2e-workbench ·
https://github.com/reyzor1991/foundry-vtt-pf2e-action-support/blob/master/ACTIONS.md ·
https://github.com/reyzor1991/pf2e-automations · https://github.com/reyzor1991/pf2e-macros ·
https://github.com/reyzor1991/foundry-vtt-pf2e-reaction ·
https://github.com/silvative/pf2e-exploration-effects ·
https://github.com/IcyLemonZ/pf2e-exploration-activities ·
https://github.com/reonZ/pf2e-dailies · https://github.com/foundryvtt/pf2e/issues/6290
