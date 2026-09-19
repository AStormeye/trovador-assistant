# Changelog — Trovador Assistant

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).

## [0.1.0] — 2026-09-18
### Adicionado
- Scaffold do módulo (FASE 1): carrega, registra settings, resolve o adaptador
  de sistema e detecta módulos com sobreposição.
- `AdapterRegistry` com adaptador **pf2e** ativo e **dnd5e** como stub, provando
  o contrato de extensibilidade.
- API pública em `game.modules.get("trovador-assistant").api` e em
  `globalThis.TrovadorAssistant`.
- Aviso quando `pf2e.automation.removeExpiredEffects`, `pf2e.automation.iwr` ou
  `CONFIG.time.roundTime` estão fora do esperado.
- i18n completo em pt-BR e en.

### Notas
- O módulo é **inerte** nesta versão: não mede alcance, não aplica efeitos e não
  mexe no tempo. Isso chega nas fases seguintes.
- `PF2eAdapter.onWorldTimeChange` já traz a correção de A17 (o Pathfinder 2e não
  expira efeitos por tempo durante um encontro iniciado), mas ninguém a chama
  ainda — a ligação acontece na FASE 2.
