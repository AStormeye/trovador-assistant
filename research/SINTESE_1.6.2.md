# Síntese — Trovador Assistant 1.6.2 (29/10/2026)

Para quem for continuar o módulo a partir do contexto de Core Rules. Cobre o
que mudou na sessão de 28/10, por quê, e dois avisos que mudam o que você faz
antes de mexer em qualquer coisa.

---

## 1. O aviso que vem primeiro: o repositório estava parado na 1.4.6

As FASES 9, 9b, 10 e 11 — versões **1.5.0, 1.6.0 e 1.6.1** — foram escritas no
disco ao longo do mês e **nunca commitadas**. Um `git add -A` meu hoje varreu
tudo junto com a correção de hoje. Nada se perdeu, e o commit
(`56d2733`) tem a mistura declarada na mensagem: **40 dos 42 arquivos são
daquele mês, não da correção de hoje.**

Consequência prática: `git log` não serve para saber o que a 1.5.0 fez. Até
aqui, a fonte de verdade é o `module/CHANGELOG.md` e o `PROGRESSO.md`.
O commit **não foi empurrado** — se quiser separar a história em dois, ainda
dá; depois do push, não dá mais sem reescrever o que outra pessoa pode ter.

**Combinação sugerida:** commitar ao fim de cada versão, não ao fim do mês.
O `empacotar.py` já marca o fim natural de cada uma.

---

## 2. O que a 1.6.2 mudou

Um defeito só, e ele vale menos pelo tamanho do que pela forma.

### O que aconteceu na mesa
O Will clicou com o botão direito numa imunidade, **cancelou o pop-up, e a
imunidade sumiu assim mesmo**.

### O que o log provou
O módulo registra uma linha toda vez que remove uma recarga
(`cooldown <id>: removidas N entrada(s)`). Em quatro horas de sessão **essa
linha não existe**. A remoção não partiu do módulo.

### A causa
O **PF2e 8.6.1** passou a desenhar o painel de efeitos num elemento novo
(`#pf2e-effects-panel`, em `#ui-middle`) e deixou o antigo
(`#effects-panel`, em `#ui-right-column-1`) no lugar, vazio. Nosso ouvinte de
clique direito se prendia à raiz entregue pelo gancho `renderEffectsPanel`, e
ficou preso ao elemento velho. Conferido no DOM da mesa: o antigo tinha a marca
`data-ta-ligado="1"`, o vivo não tinha ouvinte nenhum.

**Nada quebrou. Nada apareceu no log.** A interceptação simplesmente parou de
acontecer quando o sistema atualizou, e o clique direito voltou a apagar a
imunidade direto. É a forma de defeito mais cara deste projeto, e a terceira
vez que ela aparece: a `activate()` isolada por peças (1.4.1) e a ordem do
portão do Mestre (1.4.6) nasceram da mesma família.

### O conserto
`module/scripts/apps/entrypoints.js`:

- `ligarPainelDeEfeitos(adaptador)` passou a receber o **adaptador**, não uma
  raiz, e registra **um** ouvinte em `document`, em **captura**, com guarda de
  idempotência em `globalThis.__taMenuDeEfeitos__`. Em captura no documento, a
  escuta chega antes de qualquer ouvinte de qualquer descendente **por regra do
  DOM, não por ordem de registro** — deixa de importar onde o sistema desenha o
  painel. De quebra passa a cobrir a aba de efeitos da ficha e o HUD do token,
  que nunca estiveram cobertos.
- Os ganchos `renderEffectsPanel` / `renderEffectsPanelPF2e` **saíram** de
  `registrarEntradas`.
- Nova função `atorDoEfeito(itemId)`: procura o dono do efeito no token
  selecionado, no personagem do usuário, **nas fichas abertas** e, por último,
  no diretório. Antes olhava só os dois primeiros — e o Mestre costuma não ter
  personagem nem token selecionado ao olhar a ficha de alguém, que era
  justamente quando o clique escapava.
- **Grupo de uma entrada não abre mais o pop-up.** A janela existe para
  desempatar entre curandeiros; com um só não há empate, e abrir uma janela
  cuja resposta não muda nada é pior que não abrir — foi exatamente o que o
  Will viu. Agora: uma entrada segue o caminho de qualquer efeito do Pathfinder
  (o clique direito apaga); acima de uma, a exclusão é barrada em
  `preDeleteItem` e quem decide é a janela, onde **cancelar cancela**.

`module/module.json`: versão **1.6.2**, e `verified` do PF2e de 8.5.0 para
**8.6.1** — estávamos declarando compatibilidade com uma versão que a mesa já
não usa.

`testes/sanidade.test.mjs`: bloco 10, estático. Exige que a escuta seja no
documento e em captura e que não sobre gancho de render de painel. Este defeito
não quebra nada e não aparece no log, então o que o protege **não pode ser a
próxima sessão de jogo**.

Suíte: **11 arquivos, todos verdes.**

---

## 3. O que o log entregou além do que foi reportado

**O Guidance funcionou no cliente do Mestre.** Efeito aplicado no Bighorn,
imunidade aplicada, rank 1, nenhum erro. O erro que o Mykhael viu foi no
cliente **dele**, e só o do Mestre estava sendo gravado. É a mesma lição de
setembro: Mestre e jogador veem coisas diferentes, e é na diferença que os
defeitos moram. **Na próxima mesa, gravar nas duas pontas** — ou melhor,
transformar `ferramentas/gravador.js` numa setting do módulo que arma sozinha
no `ready`, e aí não depende de ninguém colar nada.

**111 erros na sessão, nenhum nosso.** Dois merecem decisão:

- **`pf2e-sustain-reminder` (1.1.0)** está instalado e quebrando — e nós
  construímos nossa própria pergunta de Sustentar na 1.6.0. Dois módulos
  fazendo o mesmo trabalho é duplicação esperando para acontecer.
- **`pf2e-summons-assistant` (2.20.6)** erra 11 vezes por sessão
  (`Flag scope "pf2e-toolbelt" is not valid`) e mais 4 em `reading 'summoner'`:
  procura um módulo que não está instalado.

Ruído conhecido, sem ação: `pf2e-quick-creature-builder`, `arms-reach` e
`monks-active-tiles` erram a cada render; ~30 `Invalid Asset` de packs de token
e do JB2A.

---

## 4. Estado, para quem pegar daqui

- **1.6.2** empacotada em `_instalar/`, 11 testes verdes, instalada na mesa.
- **Dívida maior:** FASES 9a, 9b e 10 seguem *código pronto, teste de mesa
  pendente*. A sessão de 28/10 encostou no Guidance (FASE 10) e nada mais.
- **FASE 6** — atividades de 10 minutos suspensas — continua sendo o último dos
  seis pedidos originais nunca construído.
- **Nunca testado:** trocar de cena com o par montado.
- O repositório está 2 commits à frente de `origin/main`, não empurrado.
