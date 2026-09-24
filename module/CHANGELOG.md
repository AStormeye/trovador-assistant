# Changelog — Trovador Assistant

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).

## [0.3.2] — 2026-09-24
### Corrigido
- **Ward Medic não aumentava o número de alvos.** As condições do catálogo só
  sabiam ler *roll options*, que fora de uma rolagem não trazem a proficiência.
  Agora entendem também a forma `proficiency:medicine:expert`, que era a prevista
  na arquitetura, e vale para Expert **ou melhor**.
- **Linha de efeito continuava severa com criaturas grandes.** Os traços saíam
  só do centro de quem age; um token Grande tem o centro no meio de quatro
  quadrados, e uma parede interna bloqueava saídas que existem pelas bordas.
  Agora os dois lados são amostrados.

### Nota sobre a 0.3.1
O "defeito" do alcance de toque anunciado na 0.3.1 **não existia**: os 10 pés
eram o reach correto de uma criatura Grande, como o teste com a personagem em
dois tamanhos mostrou. A mudança para o alcance do corpo continua valendo por
ser a medida certa — ela impede que uma arma de alcance estenda magias de toque
— mas não corrigia nada que estivesse errado.

## [0.3.1] — 2026-09-24
### Corrigido
Três defeitos que o teste da resolução de alvos revelou em mesa:
- **Magias de toque alcançavam longe demais.** O alcance de toque vinha do
  maior alcance de ataque do personagem, então quem empunhava uma arma de
  alcance ganhava 10 pés de toque. Agora vem do alcance do corpo, ignorando
  armas.
- **Aliados fora do grupo não apareciam.** Só membros da party entravam na
  lista; um NPC aliado, um familiar ou um companheiro animal ao lado ficava
  invisível. Agora todos os tokens da cena são considerados, com os filtros de
  regra fazendo a triagem — e respeitando a visibilidade, para que ninguém
  descubra um inimigo escondido pela lista de alvos.
- **Linha de efeito bloqueava até quem estava encostado.** Um único traço de
  centro a centro raspava quinas de parede. Agora vários pontos do alvo são
  testados e basta um caminho livre, o que reflete a regra de que uma fresta
  pequena já mantém a linha.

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
