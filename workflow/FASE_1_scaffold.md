# FASE 1 — Scaffold (módulo carrega)

## Antes de começar
`PROGRESSO.md` → `00_CONTEXTO.md` → `01_ARQUITETURA.md` §10 → handoff da FASE 0.
**Pré-requisito:** FASE 0 concluída e **P1 (nome do módulo) resolvido com o Will**.

## Objetivo
`trovador-assistant` aparece na lista de módulos, ativa sem erro, loga o adaptador
ativo — e ainda **inerte**.

## Tarefas
1. `module/module.json`: id, title, version `0.1.0`, `compatibility` conforme
   FASE 0, `esmodules`, `languages` (en + pt-BR), `styles`,
   `relationships.systems: [pf2e]`, `recommends: [socketlib]`, license
   `All Rights Reserved — O Trovador`, urls do repo `AStormeye/trovador-assistant`.
2. Árvore de `module/scripts/` conforme §10 da arquitetura, com stubs.
3. `main.js`: bootstrap `init` → `setup` → `ready`, registro de settings (§11),
   registro do `AdapterRegistry`, só com logs.
4. `AdapterRegistry` resolvendo por `game.system.id`; logar
   "adaptador pf2e ativo" ou "modo inerte".
5. i18n mínimo nos dois idiomas.
6. Detecção de conflitos (§12) logando um aviso único.
7. Instalar no Foundry do Will (**G5**: só dentro de
   `Data/modules/trovador-assistant/`; upload por SFTP + unzip via SSH, como no
   Shapeshift — o `Z:\` é read-only pela ponte).

## Critério de aceite
Ativar num mundo PF2e → console mostra o adaptador ativo, zero erros. Num mundo
de outro sistema → "modo inerte".

## O que NÃO fazer
Nenhuma lógica de alvo, efeito, cooldown ou tempo ainda.

## HANDOFF — FASE 1
```
- Data / agente: 2026-09-18 / Claude (sessão com o Will)
- Status final: CÓDIGO PRONTO — aguardando instalação e verificação no servidor

- O que foi feito:
  module.json (id trovador-assistant, 0.1.0, compatibility min 14 / verified 14,
    "socket": true, relationships pf2e 8.x + socketlib recomendado, licença
    All Rights Reserved)
  scripts/main.js — bootstrap init/setup/ready, API em
    game.modules.get(MODULE_ID).api e em globalThis.TrovadorAssistant
  core/constants.js  — MODULE_ID, FLAG_SCOPE, SETTINGS, log, t(), setting()
  core/settings.js   — 6 world + 2 client + 2 internas (pendingQueue,
                       catalogOverrides)
  core/SystemAdapter.js  — contrato completo, com TODO(FASE n) por bloco
  core/AdapterRegistry.js — resolve por game.system.id, expõe .inert
  core/conflicts.js  — detecta pf2e-automations, pf2e-action-support,
                       pf2e-toolbelt, xdy-pf2e-workbench, times-up, about-time;
                       avisa uma vez, só para o GM, e não desliga nada
  adapters/pf2e/PF2eAdapter.js — ativo; avisa se removeExpiredEffects, iwr ou
                       roundTime estiverem fora do esperado; já CARREGA a
                       correção de A17 em onWorldTimeChange (ver abaixo)
  adapters/dnd5e/Dnd5eAdapter.js — stub (prova o contrato, D2)
  lang/pt-BR.json e lang/en.json — 24 chaves cada, paridade verificada
  styles/trovador-assistant.css — tokens de cor O Trovador + estados de candidato
  LICENSE, README.md, CHANGELOG.md, e ../INSTALL.md
  trovador-assistant.zip — 19 arquivos, module.json na RAIZ

- O que ficou pendente:
  Instalar no servidor e conferir o critério de aceite (INSTALL.md).
  Enquanto isso não acontece, a FASE 1 não está concluída.

- Decisões tomadas (e por quê):
  * "socket": true no module.json desde o primeiro commit — é exatamente o que
    falta no trovador-shapeshift e quebra o socketlib lá.
  * PF2eAdapter.onWorldTimeChange já contém a correção de A17 (com a guarda
    |dt| <= CONFIG.time.roundTime), mas NINGUÉM A CHAMA nesta fase. O módulo
    precisa ficar inerte na FASE 1; a ligação é tarefa da FASE 2. Escrevi agora
    porque o raciocínio estava fresco e o comentário do método carrega a
    justificativa inteira.
  * A correção mora no adaptador, não no núcleo: game.pf2e é do sistema (R3).
  * Settings internas (pendingQueue, catalogOverrides) já registradas, com
    config: false, para as FASES 6 e 7 não precisarem mexer em settings.js.

- Próximo agente deve saber:
  * Nada de string de i18n solta: use t("Settings.x.Name"). Há um verificador de
    paridade pt-BR/en no histórico desta sessão; rode algo equivalente ao mexer
    nas traduções.
  * Nada de chave de setting solta: use SETTINGS.*.
  * setting(key, fallback) não explode se a setting não existir — use nos
    caminhos que rodam cedo.
  * O zip é gerado a partir de module/ com o module.json na raiz. Se o unzip no
    servidor criar um nível a mais, a instalação falha em silêncio.
```
