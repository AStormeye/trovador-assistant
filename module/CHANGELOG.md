# Changelog — Trovador Assistant

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).

## [0.3.0] — 2026-09-24
### Adicionado
- `TargetResolver`: dado quem age e o que está sendo usado, devolve todos os
  alvos possíveis com **estado e motivo** — elegível, fora de alcance, imune,
  sem linha de efeito, alvo não disposto, não aplicável, já afetado. A lista
  nunca esconde ninguém: quem não pode ser alvo aparece com a razão escrita.
- Medição de distância pelas regras do Pathfinder 2e, delegando ao helper do
  próprio sistema, com implementação de reserva que reproduz a contagem
  5/10/5 e a exceção do alcance de 10 pés na diagonal.
- Alcance de toque tratado como **reach desarmado** de quem age, e não como
  "adjacente" — criaturas grandes alcançam mais longe.
- Linha de efeito opcional, testada contra barreiras que bloqueiam movimento e
  não contra visão, porque no Pathfinder 2e enxergar é irrelevante.
- `TrovadorAssistant.targets.resolve()` na API, para macros.

## [0.2.0] — 2026-09-18
### Adicionado
- `TimeService`: fachada de tempo com unidades lidas do calendário (nunca 3600
  fixo), avanço roteado para o Mestre, formatação de data in-world e **um único**
  ouvinte de `updateWorldTime`, idempotente e restrito ao Mestre eleito.
- `SocketBridge` sobre socketlib, com um despachante único que aceita handlers
  registrados a qualquer momento pelas fases seguintes.
- `calendars.js`: cascata de calendários (Eion Day&Night → Seasons & Stars →
  Simple Calendar → nativo do Foundry).
- **Autoteste**, com botão na tela de configuração do módulo: confere versões,
  as três settings críticas do sistema, calendário, unidades e a exposição ao
  problema de expiração em combate. Relatório copiável.
- `TrovadorAssistant.time`, `.socket`, `.diagnose()` e `.diagnoseText()` na API.

### Corrigido
- **Efeitos não expiravam quando o Mestre adiantava o relógio durante um
  encontro.** O Pathfinder 2e só expira efeitos por tempo fora de combate; com um
  encontro em andamento, apenas a passagem de turno os encerra. Agora o módulo
  pede ao próprio sistema para reavaliar as durações quando o relógio salta mais
  que uma rodada. Avanços de rodada continuam intocados, porque na fronteira
  exata do vencimento quem decide é a iniciativa do turno.
  Setting: *Expirar efeitos durante o combate*.

### Alterado
- A formatação de data saiu do adaptador do Pathfinder 2e para o núcleo:
  calendário não é assunto de sistema.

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
