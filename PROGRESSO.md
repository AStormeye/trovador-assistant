# PROGRESSO — Trovador Assistant

Atualize este arquivo ao fim de **toda** sessão. É o primeiro arquivo que o
próximo agente lê.

## Estado das fases

| Fase | Título | Status | Data | Agente |
|---|---|---|---|---|
| — | Spec e pacote de trabalho | **concluída** | 2026-09-18 | Claude (sessão Will) |
| 0 | Diagnóstico do ambiente e da ponte de tempo | **concluída** | 2026-09-18 | Claude |
| 1 | Scaffold (módulo carrega) | **concluída** | 2026-09-18 | Claude |
| 2 | TimeService + Diagnostics | **concluída** | 2026-09-24 | Claude |
| 3 | TargetResolver (pedido 1) | **concluída** | 2026-09-24 | Claude |
| 4 | CooldownRegistry (pedidos 3 e 4) + painel | **concluída** | 2026-09-24 | Claude |
| 5 | ActionCatalog + ResolutionEngine + AssistDialog (pedido 2) | **concluída** (fechada em mesa na 1.0.0) | 2026-09-26 | Claude |
| 6 | PendingQueue + PendingPanel (pedido 6) | **pendente — é o próximo** | | |
| 7 | Ampliação do catálogo | **em andamento** (28 ações, 8 arquivos) | 2026-09-28 | Claude |
| 8 | Testes, polimento, empacotamento | **em andamento** (10 testes verdes; bateria de jogador entregue e **nunca rodada**) | 2026-09-28 | Claude |
| 9a | Hieromancer: Anoint, Pronounce sem Destiny, imunidade no fim, reações manuais (E1–E4, E7, E8) | **código pronto (1.5.0), falta teste em mesa** | 2026-10-21 | Claude |
| 9b | Hieromancer: Destiny e Sustentar (E5, E6, E9) | **código pronto (1.5.0), falta teste em mesa** | 2026-10-21 | Claude |
| 10 | Catálogo comum: 45 magias de buff + 3 ações de perícia (só JSON) | **dados prontos (1.5.0), falta teste em mesa** | 2026-10-22 | Claude |
| 10b | Treat Poison/Disease, First Aid, No Cause for Alarm, Aid, cooldown por grau | pendente | | |
| 11 | Correções da mesa: uso pela ficha (caixa de escolhas), pergunta de Sustentar no início do turno, Blessing em dobro | **código pronto (1.6.0), falta teste** | 2026-10-23 | Claude |
| — | Pendência A1: conjuração pelo Assistant gasta o espaço; recusa do sistema é final | **código pronto (1.6.1), 11 testes verdes, falta teste em mesa** | 2026-10-23 | Claude (Eion Foundry — Desenvolvimento I) |

**Onde paramos (2026-09-28, 1.4.2).** Cinco dos seis pedidos originais estão de
pé e testados em mesa. Falta a **FASE 6**: as atividades de exploração de 10
minutos que ficam suspensas até o relógio andar — o pedido 6, o único dos seis
que nunca foi construído. E falta **rodar a bateria de jogador**
(`research/TESTE_JOGADOR.js`), entregue na 1.3.0: ela é a única coisa que ainda
não sabemos, porque tudo que foi testado até aqui foi testado como mestre.

## Achados / pendências

- **PENDENTE (17/11/2026) — o botão do HUD do token está sem a caixa.**
  Reportado pelo Will: o botão aparece no HUD, à esquerda da token, mas **sem
  a moldura** que os outros ícones de controle têm — só o ícone solto.
  *Nada foi alterado; isto é só o registro.*

  **Onde:** `module/scripts/apps/entrypoints.js`, `injetarNoHud()` (~linha 174).
  O botão é criado como `<button class="control-icon trovador-assistant-hud">`
  e inserido em `.col.left`.

  **Por que isto é plausível:** a nossa folha de estilo **não desenha caixa
  nenhuma** — `trovador-assistant.css` só tem `.trovador-assistant-hud i`
  (cor do ícone) e `:hover`. A moldura sempre veio emprestada do
  `.control-icon` do próprio Foundry. Então o sintoma é consistente com o
  Foundry ter mudado o HUD do token: outra classe, outra estrutura, ou um
  seletor mais específico (algo como `#token-hud .col > div.control-icon`)
  que o nosso `<button>` deixou de casar.

  **É a mesma família de defeito do clique direito da 1.6.2**: depender da
  marcação do sistema, que muda de versão sem avisar. Lá a cura foi parar de
  depender; aqui a dependência é só visual, então talvez a cura certa seja
  **desenhar a caixa na nossa folha** em vez de herdá-la — aí o botão fica
  igual com qualquer versão.

  **Um dado que reforça a hipótese:** conferido hoje, **nem o `injetarNoHud`
  nem as regras de HUD da folha de estilo mudaram desde o último commit** — o
  nosso lado está igual ao que funcionava. O que mudou foi o ambiente.

  **Como confirmar antes de mexer** (console, com um token selecionado):
  comparar `getComputedStyle` do nosso botão com o de um ícone nativo do HUD,
  e conferir que elemento e que classes o Foundry usa hoje para eles.

- **1.6.1 (2026-10-23) — o Haste "pela via item" era um furo, não um detalhe.**
  O `cast()` do PF2e 8.6.1 recusa direito (avisa e não posta card) quando não
  há espaço, Foco ou uso inato. A cascata tratava essa recusa como "via
  indisponível" e seguia para `item`, que posta o card sem gastar nada — o
  efeito entrava de graça. Agora a via `spell` devolve `RECUSADO` e a cascata
  para; a via `item` recusa magias com entrada. Lição, a mesma da 0.9.0 por
  outro lado: **"não existe aqui" e "o sistema disse não" são respostas
  diferentes, e só a primeira autoriza tentar outra via.**
  Em aberto: o rank da conjuração espontânea é sempre o BASE da magia (não há
  escolha de rank no painel) — conjurar Haste no 7º continua sendo pela ficha.
  Os testes de catálogo/efeitos/manobras estavam vermelhos desde a 1.5.0/1.6.0
  (rótulo escrito, Scare to Death etc.) e foram alinhados; Goblin Song aparece
  como `pend` até a FASE 10b.
- **Trovador Shapeshift 1.1.1:** `"socket": true` no `module.json` (pendência A3).

- **2026-10-23 — síntese geral para as próximas conversas:** `research/14_sintese_2026-10-23.md` (cópia de `Core Rules/Eion_Sintese_Estado_2026-10-23.md`): versões, guia de instalação da 1.6.0, testes que faltam e pendências.

- **1.5.0 (2026-10-21) — FASE 9a, antes da 6 por decisão do Will.** 9b entrou junto (Destiny e Sustentar), a pedido do Will. O motor
  ganhou catálogo externo, filtros de alvo com contexto de origem, imunidade no
  fim do efeito e recarga por turno, tudo genérico. O Hieromancer vem do
  `eion-homebrew` 1.6.0. **Nada disto rodou em mesa ainda.** Ver o handoff da
  FASE 9a.

- **1.4.6 (2026-09-28) — dois defeitos meus, a mesma família: código certo, no
  lugar errado.**
  (a) O bloco de tamanho escorregou para DEPOIS do portão `if (!isGM)` na
  1.4.5, e o jogador parou de ver "grande demais". A fronteira ali separa
  **o que o personagem sabe** (recarga: ele lembra que tratou; tamanho: ele vê
  a Bulette) do **que ele não tem como saber** (imunidade da criatura). Um
  teste estático agora tranca a ordem, porque este defeito não quebra nada,
  não aparece no log, só some da tela.
  (b) As artes só pegavam nos efeitos SINTETIZADOS. As três recargas com
  `effectUuid` vêm prontas do compêndio e nunca passam pelo `iconeDe`: a
  imunidade ao Tratar Ferimentos ficava com o ícone do saco de dormir, que é o
  da própria ação — a mesma confusão que as artes vieram desfazer, na metade
  do problema que eu não tinha olhado.
- **1.4.6 CONFERIDA NA MESA, no cliente do jogador.** A Bulette agora diz
  "grande demais — no máximo 1 tamanho acima do seu, e este está 2 acima" e
  bloqueia, para o Biel também; a imunidade de teste nasceu com
  `assets/imunidade.webp` e se desfez sozinha; e nenhuma imunidade de criatura
  vazou para o painel dele. As duas metades do portão estão cada uma do seu
  lado.
- **A régua enxerga elevação, e com a diagonal do PF2e (confirmado em mesa).**
  Manticore a 25 pés de distância e 25 de altura = **35 pés** pelo módulo
  (5,10,5,10,5), contra 37,5 da régua genérica do Foundry. Fora do alcance de
  30 pés do Desmoralizar, corretamente. Nunca tínhamos testado elevação.
- **Sem falso positivo de imunidade por traço:** o Will-o'-Wisp é imune a
  `magic` e o Desmoralizar seguiu sendo oferecido contra ele. O traço da ação é
  mental, não mágico — a precisão do predicado se sustenta nos dois sentidos.
- **A marca foi conferida na tela** (máscara resolvida, `currentColor`
  aplicado). Era o único item da 1.4.5 cujo defeito seria silencioso.

- **1.4.5 (2026-09-28) — as artes entraram, e a ordem de escolha do ícone
  estava contra elas.** O `img` declarado era o TERCEIRO da fila, atrás do item
  que foi usado: a imunidade ao Escudo sempre ficaria com o ícone do Escudo, e
  as artes novas nunca apareceriam. Ou seja, o defeito que elas vieram
  consertar era o mesmo que as manteria invisíveis. Declarar um `img` é escolha
  deliberada de quem escreveu a definição; herdar do item é o que se faz na
  falta dela — o `img` passou para primeiro.
- **O Will gerou uma arte a mais e ela caiu exatamente numa lacuna.** Duas
  silhuetas humanas fundindo numa só: não é variante da montaria, é o
  Fundir-se no Eidolon da 1.4.4, que ainda não tinha desenho.
- **A marca perdeu o buraco de ressonância de propósito.** Com ele, a 16 px, a
  silhueta lê como o algarismo 6 — comparei três variantes ampliadas lado a
  lado. O furo é a primeira coisa que a redução vira ruído. O que sustenta o
  desenho é a proporção (caixa em pera, braço longo, cravelhame dobrado). E ela
  entra como MÁSCARA no CSS, não como `<img>`: a barra de controles tinge o
  ícone, e imagem não se deixa tingir.
- **Teste novo: toda arte declarada existe no pacote.** O modo de falhar é
  traiçoeiro — caminho errado não quebra nada, só troca o ícone pelo genérico
  ou, no caso da marca, deixa o botão invisível, porque máscara que não carrega
  não pinta nada.
- **Falta conferir na tela:** a marca no botão da ficha e no menu do Mestre.
  É o único item da 1.4.5 cujo defeito seria silencioso.

- **1.4.4 (2026-09-28) — a rodada com a 1.4.3 na mesa.** Cinco itens do Will.
  (a) "Nada em vigor" aparecia por cima dos ícones: a seção ganhou duas metades
  na 1.4.3 e a linha de vazio continuou falando só pela primeira.
  (b) A token da montaria continuava visível — e a causa NÃO era o `alpha`.
  Medido no Foundry da mesa: o alpha do documento vai direto para o mesh, zero
  apaga mesmo; o par da cena é que fora montado ANTES da 1.4.2 e não tinha o
  registro novo. Daí duas coisas: `esconder` passou a calar também nome e
  barras da token (filhos separados, apareciam no hover), e existe um reparo no
  arranque para os pares herdados — pedir à mesa que desmonte e monte de novo é
  transferir para ela um trabalho do código.
  (c) A imunidade da criatura saiu do painel do jogador. **É decisão de jogo:**
  o personagem não sabe que o esqueleto é imune a mental, e perder a ação
  descobrindo é o jogo acontecendo. Só o Mestre vê, e para ele NÃO bloqueia,
  porque ele precisa resolver a ação perdida. As recargas do módulo seguem
  visíveis e bloqueando para todos — aquilo o personagem sabe.
  (d) Titan Wrestler: o limite de tamanho virou número com exceções declaradas
  ao lado, avaliadas pelas condições do catálogo. **Esta edição do feat inclui
  Reposicionar**, que a anterior não incluía — de novo, ler o compêndio salvou.
  (e) Fundir-se no Eidolon: a mesma máquina da montaria com os papéis trocados.
- **A inversão do par, para quem mexer nisto depois.** Quem carrega a marca
  `montado` é sempre **quem fica com a token**, e `montariaUuid` aponta sempre
  para **quem foi escondido**. Montaria: cavaleiro → bicho. Eidolon: eidolon →
  invocador. Os nomes dos campos vieram do primeiro caso e ficaram.
  E a fusão **não pergunta** nada: *"You can't be separately targeted while you
  are melded into the eidolon"*. A guarda é `parPergunta`.
- **`research/ICONES.md` reescrito** com briefing de arte por ícone, além de
  formato e dimensão. Sete peças: quatro marcadores (imunidade, recarga,
  saciedade, montado), ícone 512×512, capa 1170×330 e a marca em SVG
  monocromático. O `imunidade.webp` sozinho cobre 7 das 12 recargas.

- **Manobras contra três inimigos, dois clientes (28/09) — três defeitos de
  regra.** A cena tinha Skeleton Guard (`med`, imune a `mental`), Manticore
  (`lg`) e Bulette (`huge`), e a Rih'la (`med`) com **zero mãos livres**.
  (a) Desmoralizar e Bon Mot eram oferecidos contra o esqueleto imune a mental.
  (b) As cinco manobras físicas eram oferecidas contra a Bulette, que está dois
  degraus acima — todas dizem *"The target can't be more than one size larger
  than you"*, inclusive o Disarm, que eu lembrava sem o limite e TEM (conferido
  no `pf2e.actionspf2e`, não de memória). (c) As cinco eram oferecidas a quem
  está sem mão livre, que é requisito impresso nas cinco.
  Corrigidos na 1.4.3 com `maxTargetSizeDiff`, a condição `free-hand` e a
  alternativa `holding-grapple` do Reposicionar.
- **Traço declarado de memória é falso positivo à espera.** Eu havia escrito
  `visual` no Desmoralizar e `manipulate` nas manobras físicas; o compêndio do
  sistema diz outra coisa. Como o traço é o que dispara a imunidade, um traço a
  mais inventa uma imunidade que a regra não tem. Agora os traços são os do
  `pf2e.actionspf2e`, lidos na mesa.
- **Painel reorganizado (1.4.3):** três seções irmãs em ordem alfabética —
  Ações, Companheiros, Em vigor agora. Companheiro e montaria deixaram de ser
  faixa solta no topo e viraram seção com nome, visível mesmo vazia. E o Em
  vigor agora ganhou os selos de TUDO que está pegando no personagem, efeitos e
  condições, como o HUD da token.
- **`research/ICONES.md`** tem a lista de artes que faltam, com formato e
  dimensão medidos na instalação (núcleo do Foundry: 256×256 WebP; condições do
  PF2e: 150×150; magias: 64×64 — adotar 256×256). O problema real não é falta
  de ícone: é que a imunidade herda o ícone da magia que a causou, e no HUD
  "Escudo ativo" e "Escudo em recarga" ficam idênticos.

- **1.4.3 (2026-09-28) — a rodada de DOIS CLIENTES.** Jogador e Mestre abertos
  ao mesmo tempo, em combate, com três inimigos na cena. Essa configuração —
  que nunca tínhamos tido — derrubou duas coisas de uma vez.
  **(a) A CD nunca foi desenhada, para ninguém.** O `<span class="ta-cd">` era
  montado na linha do alvo e descartado antes de entrar no HTML. Estilo,
  tradução e a decisão "Mestre vê o número, jogador vê ?" estavam todos
  prontos; faltava a variável entrar na lista. Invisível desde a 1.2.0, porque
  só se percebe com um inimigo na cena e todo teste anterior foi sem inimigos.
  **(b) Desmoralizar era oferecido contra um esqueleto imune a `mental`.** A
  imunidade do PF2e é um predicado `or: [damage:type:mental, and:
  [item:type:effect, item:trait:mental]]`: bloqueia dano mental e EFEITOS com o
  traço. Frightened, solta, não tem traço nenhum — então `isImmuneTo(condição)`
  responde "não é imune" e, pelo modelo do sistema, acerta: o traço mora na
  AÇÃO, e a ação não é um item que ele veja chegando. Lacuna real do PF2e.
  Corrigido declarando os traços impressos no catálogo e montando a pergunta na
  forma que o predicado entende — quem responde continua sendo o sistema.
  **A lição:** a bateria do jogador passou com zero falhas na cena SEM inimigos
  e não viu nenhuma das duas. Teste que não tem adversário não testa ação
  ofensiva.
- **Confirmado em mesa na mesma rodada:** fora de alcance agora informa em vez
  de dar erro (`Trip`, `Grapple`, `Shove`, `Disarm`: "out of range — 10 ft,
  range 5 ft", bloqueados, 0 de 3 elegíveis), e a régua de 30 pés do
  Desmoralizar listou os três inimigos com as distâncias certas.
- **Nota de segurança que vale registrar:** o cliente do jogador CONSEGUE ler a
  CD e a CA de um inimigo que ele não pode observar (`targetDC` devolveu 14,
  `ac.value` 18, com `testUserPermission(OBSERVER) === false`). O Foundry
  entrega os dados do ator a todos os clientes; esconder é cortesia de
  interface, não barreira. Por isso a 1.4.2 parou de CALCULAR a CD para quem
  não pode vê-la — não adianta esconder no desenho o que já está no contexto.

- **A BATERIA DE JOGADOR FOI RODADA (2026-09-28), e passou.** Primeira vez em
  todo o projeto que o módulo foi testado de dentro de um cliente que não é o
  do Mestre — conta do Biel, personagem Rih'la, cena "Mar de Areia - Regional",
  módulo 1.4.1. **Zero falhas.** O que ficou provado, e que nenhum teste de
  Mestre conseguia provar: um jogador **aplica e remove** uma imunidade na
  ficha de um aliado que não é dele (Dédalo Sarapau) — socketlib e GM eleito
  funcionam de ponta a ponta; a lista de alvos **não vazou** nenhum token que
  o jogador não enxerga; a ferramenta do Mestre **não aparece** no menu dele; e
  o botão "Assistant" está no cabeçalho da ficha, com o nome escrito, ao lado
  do "Shapeshift". Sem escrita sem Mestre conectado: o `activeGM` estava nulo
  no começo e a própria bateria apontou isso como limite antes de qualquer
  teste — o aviso funciona.
- **Três coisas que só apareceram porque o teste rodou num cliente de jogador.**
  (a) A token da montaria já estava com `alpha: 0` na mesa — contorno manual da
  queixa do fantasma — e a 1.4.2, como eu a tinha escrito, **guardaria esse 0 e
  devolveria a montaria invisível para sempre** ao desmontar. (b) A CD era
  calculada para todos e escondida só no desenho: o número ia no contexto do
  cliente do jogador, a um F12 de distância. (c) O caminho da exploração não
  era testável — só o painel o alcançava, e só quando a cena não tinha token do
  personagem, condição que nenhuma bateria monta. Os três estão corrigidos na
  1.4.2, e o terceiro virou `api.targets.resolveInParty`, exercitado ao vivo:
  sete membros do grupo, distância 0, todos elegíveis.
- **O que a bateria NÃO cobriu e continua em aberto.** Resolver uma ação de
  verdade pelo painel, como jogador, num aliado que não é dele, e ver a cura e
  a imunidade entrarem — falta fazer com o olho. E a CD: não havia inimigo na
  cena, então a linha "CD ?" nunca chegou a ser desenhada.

- **1.4.2 (2026-09-28) — dois ajustes de mesa na montaria.** A token do bicho
  agora some de verdade: `hidden` tira a token dos jogadores, mas o mestre
  continuava vendo um fantasma translúcido por cima da token montada, e a
  correção é `alpha: 0` com a opacidade anterior guardada no registro do par
  (desmontar devolve o valor guardado, não um `1` chutado). E o pop-up de dano
  ganhou "Os dois": o dano assumia que todo acerto escolhe um só, o que é falso
  para área. Com os dois escolhidos, **cada um recebe a rolagem inteira e
  resolve o IWR dele** — que é exatamente a razão de a interceptação acontecer
  antes do cálculo de resistências.

- **1.4.1 (2026-09-28) — o defeito mais caro do projeto, e a lição estrutural.**
  Uma linha errada no registro do libWrapper (`${classe.name}` em vez de um
  caminho global — e o pacote do PF2e é MINIFICADO, então aquilo era uma letra)
  levantou erro dentro de `activate()`. O erro subiu e **tudo que vinha depois
  não aconteceu**, inclusive o `registrarBloqueios`. **A mesa jogou uma sessão
  inteira com as imunidades sem bloquear nada**, e o único sinal foi uma linha
  de erro perdida em duzentas de log.

  * **Lição 1: caminho de libWrapper resolve a partir do GLOBAL.** Use
    `CONFIG.Actor.documentClass.prototype.X`, nunca um nome de classe importada.
  * **Lição 2, e é a que vale para sempre: um módulo com oito subsistemas
    independentes não pode deixar um deles derrubar os outros sete.** O
    `activate()` agora isola cada peça no seu `try` e avisa alto quando alguma
    cai. Falhar em silêncio foi o que transformou um erro de uma linha numa
    sessão inteira de regra errada.
  * **Lição 3: existe uma classe de defeito que teste de comportamento não
    pega.** O código estava sintaticamente perfeito e todos os testes passavam.
    Daí `testes/sanidade.test.mjs`, que lê o TEXTO do fonte procurando padrões
    que só quebram em runtime.

- **Pendente do log de 28/09, e não é nosso:** o `trovador-shapeshift` não
  registra no socketlib — falta `"socket": true` no manifesto dele. Aparece como
  erro no arranque de toda sessão.


- **1.4.0 (2026-09-28) — montaria: duas fichas, uma token.** O Will já tinha
  visto o desenho: *"só precisamos comunicar essas duas ferramentas"*. Shapeshift
  cuida da aparência, Assistant cuida do estado, e **eles não se chamam** —
  conversam por um slug configurável. É o acoplamento mais fino possível, e se
  um dia o Shapeshift sumir a parte de estado continua de pé.

- **A decisão técnica que mais importa: o dano é interceptado ANTES do IWR.**
  Esperar a escrita dos PV mandaria para o cavaleiro um número que já passou
  pelas resistências do CAVALO. Um cavalo resistente a fogo protegeria o
  cavaleiro sem ninguém perceber. Interceptar em `applyDamage` custa embrulhar
  um método do sistema (libWrapper quando existe, remendo guardado quando não) e
  vale cada linha.

- **Salvaguarda é interceptada DEPOIS, de propósito.** Nasce de meia dúzia de
  caminhos e não há ponto único para embrulhar. Perguntar depois é menos elegante
  e muito mais confiável. **Lição geral: escolher o ponto de interceptação pelo
  que é confiável, não pelo que é bonito.**

- **Token escondida, nunca apagada** — e ela anda junto com a montada. Sem isso,
  desmontar do outro lado do vale devolveria o cavalo ao ponto de partida.

- **Em aberto:** dois cavaleiros na mesma montaria (o modelo é um par, não uma
  lista), troca de cena com o par montado (não exercitada), e sobrescrever o
  deslocamento da montaria (reversível, mas com risco de sujeira se o estado
  terminar mal).


- **1.3.1 (2026-09-25) — Apoiar pelo companheiro marcado.** O desenho é do Will
  e evitou trabalho errado: *"o apoiar é basicamente ativar a habilidade de
  apoiar da criatura que o personagem marcou"*. Eu ia catalogar os 99 benefícios
  por tipo de bicho; não era preciso — o benefício **já está na ficha do
  companheiro**, e o que faltava era o encanamento (marcar quem é o bicho, achar
  a ação, acioná-la, pôr o efeito em quem mandou).

- **O `pf2e-animal-companions` é só compêndio.** Código inteiro: 1.580 bytes,
  para um aviso de migração. **Sem API, sem hooks, sem socket, sem vínculo
  companheiro↔dono.** A marcação do assistente é a única ligação que existe.
  Consequência: estamos acoplados à FORMA DOS DADOS de um módulo sem API
  versionada, e as três irregularidades reais dele estão no teste — oito
  benefícios com `slug: null`, um com "benefit" minúsculo, e a habilidade
  `mount` que é **prosa em HTML** em dois formatos. **É o ponto mais frágil do
  projeto inteiro**; se quebrar, quebra por atualização de conteúdo de
  terceiro, não por código nosso.

- **Defeito no próprio teste do jogador, achado antes de ele sair.** Eu
  procurava a ficha só em `ui.windows`, e as fichas do PF2e vivem em
  `foundry.applications.instances` desde o Foundry 13. O teste diria "não achei
  a ficha" com ela aberta na tela. **Lição: um teste que chama API errada
  reporta defeito onde não há** — por isso agora há uma auditoria que confere se
  toda chamada de API do teste existe mesmo no módulo.


- **1.3.0 (2026-09-25) — tática, companheiros e a bateria do JOGADOR.**

  * **A bateria do jogador era a lacuna de teste mais séria do projeto.** Tudo
    foi testado pelo Mestre, que é o usuário fácil. Os três limites que só o
    cliente do jogador revela: permissão (socketlib + Mestre eleito, e falha
    quieta sem eles), vazamento (token invisível na lista, CD exposta) e acesso.
    `research/TESTE_JOGADOR.js` + roteiro em `.md` para mandar ao jogador.
  * **Aparar e Tomar Cobertura: o sistema JÁ aplica os efeitos.** Aparar é botão
    auxiliar da arma, com trava contra dobrar; Tomar Cobertura é `SimpleAction`
    com campo `effect:` que cria o `Effect: Cover` sozinho. **O módulo aperta o
    botão do sistema em vez de refazer** — e o teste agora impede que alguém
    declare `effectUuid` nessas duas. É a lição do Tratar Ferimentos ao
    contrário.
  * **O que falta no sistema, e é o que o módulo acrescenta:** cobertura não é
    DETECTADA por nada (sem `checkForCover`, sem lógica de parede, sem API) e
    nunca EXPIRA (duração `unlimited` contra uma regra que manda acabar ao sair
    do quadrado, atacar ou cair inconsciente).
  * **O sistema não tem companheiro animal.** Sem tipo de ator, sem pacote, sem
    item Support, `support` não registrado. Quem faz isso é o
    `pf2e-animal-companions` da mesa do Will, que eu não inspecionei. **É a
    maior pergunta em aberto**, e a resposta destrava os benefícios de Apoiar
    por tipo.
  * **A regra de montaria que o pedido queria** não é ação nova: companheiro
    carregando cavaleiro não pode mover e Apoiar no mesmo turno, a menos que
    tenha a habilidade `mount`.

- **PENDENTE, aguardando o Will:** como se chama a ação Apoiar na ficha dos
  companheiros da mesa dele, e onde o benefício por tipo está escrito.


- **1.2.2 (2026-09-25) — primeiro TESTE DE JOGO de verdade.** Sessão inteira com
  o grupo. O log entregou duas coisas que nenhum teste de bancada tinha pegado:

  * **Eu quebrei o Tratar Ferimentos na 1.2.0.** Embrulhei a via do sistema no
    `comCard` achando que contar o card seria o sinal honesto. Mas o
    `treatWounds()` **abre um diálogo** e volta sem card: o `comCard` via
    silêncio e dizia "nenhuma via resolveu". A ação mais usada do módulo ficou
    inútil na mesa por duas versões. **Lição: "não produziu card" não é o mesmo
    que "não aconteceu".** O diálogo era a prova e eu a ignorei. Para estas
    ações quem confirma é o ouvinte do resultado, que já existia.
  * **Ouvintes órfãos.** Quando nenhuma via resolvia, a resolução desistia mas o
    ouvinte do resultado e o bilhete da cura ficavam vivos por um minuto. A
    rolagem manual seguinte os acordava: a cura entrava sem imunidade, porque
    quem aplica a imunidade é o painel, que já tinha ido embora. **Lição: tudo
    que é armado antes de uma via tem de ser desarmado quando ela falha.**

- **MODO EXPLORAÇÃO entrou (pedido do Will na mesma sessão).** Em exploração o
  PF2e recolhe os tokens individuais e põe um do grupo no mapa regional; toda a
  triagem de alvos do módulo é geométrica e morria ali. Agora o personagem age
  pelo token do grupo, com os companheiros adjacentes. **A parte que importa e
  que tem teste: dispensar a geometria NÃO dispensa a regra** — imunidade,
  disposição e natureza do alvo continuam valendo. Era a tentação óbvia do
  atalho ("estão todos juntos, então pode tudo") e seria errada.

- **Para a próxima vez que eu for "melhorar" a honestidade de uma via:** o
  `comCard` continua certo para o `spell` (o `cast()` recusa em silêncio e
  devolve `undefined` nos dois casos). É errado para a forma legada de
  `game.pf2e.actions`, que abre diálogo. As duas coisas parecem iguais de fora e
  não são.

- **Nota de instalação, para não perder tempo de novo:** o Foundry lê o
  `module.json` no START DO SERVIÇO. Descompactar por cima com o serviço rodando
  deixa o código novo e o número de versão velho — o log da sessão dizia "1.0.0"
  carregando 24 ações, que são da 1.2.1.


- **1.2.1 (2026-09-24) — fechando as lacunas, apareceu um defeito de 1.0.0.**
  O Will pediu para preencher as lacunas que eu mesmo tinha marcado como "não
  verificado". Fechando-as, descobri que **os efeitos que escalam leem o nível
  do PRÓPRIO DOCUMENTO DE EFEITO**, não o de quem lançou — e o módulo nunca
  tocava em `system.level.value`, que vem 1 de fábrica. O Escudo de um nível 10
  (rank 5, dureza 15) entrava com **dureza 5**; o Rousing Splash dava **1d4** em
  vez de 5d4. Sem erro, sem aviso, desde a 1.0.0. **É a classe de defeito que
  nenhum teste de mesa pega**, porque não quebra nada — por isso agora tem teste
  (`testes/efeitos.test.mjs`).

- **A lacuna do alcance estava no lugar errado o tempo todo.** Nenhuma manobra
  de Atletismo imprime cláusula de alcance, e eu procurei duas versões seguidas
  no capítulo de Combate. A regra está **nos traits das armas**: *"This uses the
  weapon's reach (if different from your own)"*, a mesma frase em `trip`,
  `shove`, `disarm` e `grapple`. O "if different from your own" é o que prova
  que, sem arma, vale o seu alcance. **Lição: quando uma regra não aparece onde
  deveria, procurar no trait antes de declarar que não existe.**

- **Duas coisas sobre alcance que valem para qualquer coisa futura:** a tabela
  de Tamanho e Alcance tem DUAS colunas (Grande alto = 10 pés, Grande longo =
  5), e **alcance de 10 pés alcança 2 quadrados na diagonal**, fora da contagem
  5/10/5 — quem calcula distância à mão erra nos cantos.

- **O Escape entrou e fechou o laço do Agarrar.** Era a pendência declarada da
  1.2.0. Papéis invertidos: quem age é o agarrado e o "alvo" é quem segura,
  porque é a CD dele que vale — e o sistema não sabe quem é, então quem responde
  é a marca do módulo. Solta só daquele agarrador, como a regra manda.

- **Continua em aberto, e provavelmente para sempre:** não existe regra geral
  impressa ligando o trait `attack` ao alcance corpo a corpo; "o que conta como
  você se move" para encerrar um agarre não é qualificado; e o texto exato do
  Bon Mot no AON não é reproduzível por direito autoral (a conferência campo a
  campo bate com a reprodução licenciada do sistema).


- **1.2.0 (2026-09-24) — as sete ações ofensivas.** Bon Mot, Desmoralizar,
  Agarrar, Empurrar, Reposicionar, Derrubar, Desarmar. Duas coisas estruturais
  entraram com elas, e as duas valem para tudo que vier depois:

  * **o eixo inimigo** (`targeting.enemyOnly`) — o módulo inteiro só enxergava
    aliados até aqui;
  * **o bloco `outcomes`**, que diz o que cada grau de sucesso faz **e em
    quem**. Isto não é detalhe de implementação: **três das sete punem QUEM
    AGIU na falha crítica.** Um motor que mandasse "resultado → aplica no alvo"
    acertaria quatro e erraria três, sem nunca dar erro no console.

- **O "Pull" do pedido do Will era Reposicionar** — não existe Pull em
  Pathfinder 2e. Confirmado por ele. O Agarrar entrou depois, no meio da
  implementação.

- **A imunidade do Desmoralizar é POR ORIGEM.** O texto tem o possessivo
  (*"immune to **your** attempts"*), que é a exceção prevista pela regra de
  Temporary Immunity. Se eu tivesse travado pelo alvo, seria o quarto erro de
  regra deste projeto. O sistema PF2e não rastreia isso de forma nenhuma —
  conferido no código 8.5.1, é lacuna real e não duplicação.

- **O Agarrar é a única manobra que não é "aplica e esquece", e o sistema não
  ajuda em nada.** Dura até o fim do seu próximo turno e cai se você se mover;
  o PF2e do Foundry não implementa nenhuma das duas, não rastreia quem agarrou
  quem (a condição não tem campo para um segundo ator) e o Escape dele não
  remove condição nenhuma. Aplicar `agarrado` e ir embora deixaria a mesa com
  criaturas presas para sempre — pior que não automatizar. Daí
  `adapters/pf2e/grapple.js`. **Pendência conhecida: o Escape.** É ação do
  ALVO, e o catálogo é de ações que o personagem faz em si ou nos outros;
  quando entrar, chama `soltar()`.

- **Armadilha que vale lembrar em qualquer condição nova: a condição em
  dobro.** Derrubado, Agarrado e Preso já concedem Desprevenido sozinhos (e os
  dois últimos, Imobilizado), `inMemoryOnly`, pelo próprio sistema. Aplicar
  junto conta o −2 de CA duas vezes e ninguém percebe olhando a ficha. Preso
  também já suprime Agarrado por `overrides`.

- **Novo teste: `node testes/manobras.test.mjs`.** ~90 asserções sobre o
  catálogo ofensivo. Ele existe porque **as três correções de regra deste
  projeto foram todas erros de DADO, não de código** — o módulo rodava liso e
  aplicava a regra errada. Confere contra qual defesa cada manobra rola, em
  quem cai cada falha crítica, que nenhuma aplica condição em dobro, e que toda
  chave de texto existe nos dois idiomas.

- **Pesquisa completa em `research/08_acoes_ofensivas.md`**, com os UUIDs
  conferidos. Nota de caminho para quem for conferir de novo: no repositório do
  PF2e o branch `master` está **abandonado** desde 2025-05-31 e os pacotes
  mudaram de lugar — é `v14-dev` e `packs/pf2e/actions/`, não
  `packs/actionspf2e/`.


- **1.1.0 (2026-09-24) — a rodada da cura, e o botão do Mestre enfim.**
  Seis itens do Will, todos atendidos. Os três que valem registro:

  * **O botão do Mestre não aparecia havia três versões, e o diagnóstico veio
    da AUSÊNCIA de log.** O console dele não trazia nem a linha de sucesso nem
    o aviso de "grupo não encontrado" — logo `injetarNosControles` nunca rodou.
    Causa: `getSceneControlButtons` dispara na montagem da interface, antes do
    `ready`, e o gancho era registrado no `ready`. Foi para o `init`, mais
    `ui.controls.render()` no `ready` para o desenho que já aconteceu. **Lição
    para a próxima vez: um gancho sem log incondicional é um gancho que não dá
    para diagnosticar à distância** — agora há um `log.debug` na primeira linha.

  * **A 1.0.0 introduziu uma regressão que o teste do Will pegou e eu não.**
    Ela passou a criar efeito de verdade para recargas sem documento no
    compêndio, mas `procurarCooldown` continuou exigindo `effectUuid` — o
    efeito era escrito e nunca mais encontrado, então Glass Shield e Rousing
    Splash não bloqueavam nada. As duas pontas agora derivam o slug da MESMA
    função (`slugSintetizado`), que é a única forma de elas não divergirem de
    novo.

  * **Os caminhos de ícone eu tinha escrito de cabeça, e vários não existem.**
    `Invalid Asset` e 404 no log. Não tenho como conferir a árvore de ícones do
    Foundry daqui, então o código deixou de depender do meu palpite: o ícone
    vem do compêndio (`imgFrom`), ou do **item que a personagem usou** (sempre
    válido, e é o ícone que o jogador já reconhece), ou do caminho declarado
    **se** a auditoria do `ready` confirmar, ou de um ícone do núcleo.

- **Novo teste fora do Foundry: `node testes/cura.test.mjs`.** Curar × ferir
  para Heal e Harm, com dublê que reproduz a semântica do `isAffectedBy` do
  PF2e. **Na primeira execução pegou um defeito real:** `ator?.isAffectedBy?.()`
  num ator sem o método devolve `undefined`, que é falso, que virava "cura" —
  ou seja, o Harm curaria um vivo, em silêncio, sem erro no console. É
  exatamente a classe de defeito que teste de mesa não pega.

- **Pesquisa da API de cura do PF2e (v14-dev, 8.5.1) — vale guardar.**
  Não existe "applyHealing": cura é `applyDamage` com número NEGATIVO, e o
  sinal é decidido por quem chama (`actor/base.ts:1082`). `applyDamageFromMessage`
  **não** é exportado nem exposto em `game.pf2e` — só dá para chegar nele pelo
  botão renderizado, e ele aplica nos tokens SELECIONADOS, não nos alvos da
  ação. Por isso o módulo chama `applyDamage` direto. Detalhe que custou caro
  descobrir: `applyDamage` só roda IWR quando recebe um `DamageRoll`; com um
  número cru ele pula IWR em silêncio — então o lado do DANO tem de passar a
  rolagem inteira.

- **FASE 0 — coleta feita (2026-09-18), em `research/04_ambiente.md`.**
  Versões confirmadas (Foundry 14.367 / PF2e 8.5.0 → alvo **v14**, G1 não
  disparado). Settings ok. **Calendário escreve em `core.time`** → shim
  descartado. Falta só a rodada 0b.
- **Achado A17 — CONFIRMADO. É a causa do pedido 5.** Com encontro ativo e
  iniciado, o PF2e pula o `effectTracker.refresh()` no `updateWorldTime`; avanços
  de 600s e 3600s não removeram o efeito, só a passagem de turno removeu. A
  correção (chamar o refresh do sistema, com guarda de `roundTime`) está
  especificada na FASE 2 e em `research/04_ambiente.md`.
- **Reportar upstream:** vale abrir issue no repo do PF2e sobre esse
  comportamento. Decisão do Will.
- **Achado A16 — o calendário nativo é gregoriano.** Formatar data SEMPRE pelo
  EionDayNight.
- **Fora de escopo, mas reportado ao Will:** o `trovador-shapeshift` está com o
  socketlib quebrado — falta `"socket": true` no `module.json`. O Assistant
  Module não pode repetir isso (FASE 1).

- **spec-kit (GitHub) avaliado e NÃO adotado (2026-09-18).** Sugerido por um
  colaborador. A substância dele já existe neste pacote (`00_CONTEXTO` ≈
  constitution, `01_ARQUITETURA` ≈ spec+plan, `research/` ≈ research,
  `workflow/FASE_N` ≈ tasks, `PROGRESSO` ≈ estado), e o que ele acrescentaria de
  novo — os slash commands `/speckit.*` — instala em `.claude/commands/` para o
  agente da máquina, que não é onde este trabalho acontece. Custo de migração
  alto, ganho baixo. **Dois gates dele foram incorporados** em
  `02_WORKFLOW_AGENTES.md` §4: análise de consistência e checklist de requisitos.
  Reavaliar se o projeto passar a ser desenvolvido por agentes locais num repo.

- **Git iniciado (2026-09-18).** Commit inicial `23d3acb`, 43 arquivos, branch
  `main`. Instruções de push em `GIT.md`. **Esta sessão não pode apagar arquivos
  na pasta do Will**, então cada comando git deixa locks e temporários que são
  movidos para `_to_delete/` — o Will apaga quando puder.

- **FASE 4 — código escrito, 0.4.0 empacotada (2026-09-24).** Imunidades e
  recargas funcionando no papel: Tratar Ferimentos global de 1 h, Medicina de
  Batalha por curandeiro de 1 dia, Escudo com recarga de 10 min disparada pelo
  Shield Block. Os feats que mudam a regra (Continual Recovery, Godless Healing)
  entram por `overrides`, como dado. **Nada foi exercitado dentro do Foundry
  ainda** — ver P7 abaixo.
- **O painel entrou nesta fase, a pedido do Will**, e já na forma definitiva:
  botão na ficha, botão no HUD do token, e painel do Mestre no menu à esquerda
  com os tokens que não estão sob ownership de jogador. O botão "Resolver"
  existe e está desabilitado — a rolagem é a FASE 5.
- **Novo teste fora do Foundry: `node testes/i18n.test.mjs`.** Confere paridade
  pt-BR/inglês e se toda chave usada no código e nos DADOS existe nos dois
  idiomas. Na primeira execução pegou `Shield.NoCantrip` e `Shield.Applied`,
  usadas pelo Shield Block e inexistentes nos dois arquivos — defeito que o teste
  em mesa nunca pegaria, porque uma chave faltando não quebra nada, só imprime a
  chave crua.
- **Resíduo de documentação corrigido.** O "Como testar" da FASE 4 ainda mandava
  conferir a "varredura de segurança", que foi descartada na própria fase. Vale a
  tarefa 4: o módulo não varre nem apaga efeito vencido; ele pergunta
  `!e.isExpired`. Registrado no bloco de análise de consistência da FASE 4.

- **FASE 4 FECHADA em mesa (2026-09-24, 0.4.0).** `TA4.roteiro("Azzik",
  "Lúmen", "Arlessa")` imprimiu **OK nos dois casos que importam**: a imunidade
  do Tratar Ferimentos bloqueou os DOIS curandeiros (global) e a da Medicina de
  Batalha bloqueou só o Azzik (per-origin). Depois de adiantar o relógio, a do
  Tratar Ferimentos sumiu e a da Medicina de Batalha continuou com 23 h — os dois
  comportamentos certos. Nenhum erro do módulo no console de carga.

- **Primeira rodada de retorno do Will sobre a 0.4.0 → 0.5.0 (2026-09-24).**
  Quatro apontamentos, todos legítimos:
  1. **"Mesmo com a Imunidade, o Shield continua sendo lançado e continua
     afetando a personagem."** Era o defeito mais sério, e meu: a 0.4.0 sabia
     RESPONDER "está imune" e nada consultava essa resposta fora do painel.
     Corrigido com dois bloqueios (card de chat e criação do efeito) em
     `adapters/pf2e/enforcement.js`, atrás da setting `enforceCooldowns`.
  2. **Botão da ficha à esquerda, com o nome ao lado.** Feito.
  3. **"A tela de assistant não me permite resolver a spell/habilidade."**
     O botão Resolver passou a acionar o sistema, por uma cascata de vias
     (`adapters/pf2e/resolve.js`). Ver P9: preciso do `probe()` dele.
  4. **Imunidade sem dizer de quem veio, e uma por curandeiro enchendo a tela.**
     As imunidades que moram no alvo passaram a ser UM efeito com a lista de
     curandeiros numa flag; o nome entra na mensagem; e o botão direito no ícone
     abre a janela de remoção por curandeiro.

- **Decisão de desenho registrada (0.5.0): quem bloqueia é a ENTRADA, não a
  duração do efeito.** No efeito agrupado, cada curandeiro tem o seu `endsAt` na
  flag; a duração do efeito é o maior deles, arredondado para cima, e serve só
  para o `EffectTracker` do sistema apagar o ícone. Assim o módulo continua sem
  relógio paralelo (R6) e ainda assim guarda vários relógios dentro de um efeito.

- **Segunda rodada de retorno (0.5.0 → 0.6.0, 2026-09-24).** O Will mandou o
  console inteiro, e ele denunciou dois defeitos que nenhum dos quatro
  apontamentos dele cobria. Fica a lição de método: **pedir sempre o log inteiro,
  não só o sintoma.**
  - **`game.user.updateTokenTargets` não existe no Foundry 14.** Todas as
    resoluções rodaram sem alvo marcado, e o console dizia isso desde a primeira.
    Trocado por `token.setTarget`.
  - **Fronteira de expiração.** Adiantar exatos 600 s deixava o Escudo com
    "faltam 0s" e ainda bloqueado: na fronteira o `isExpired` do sistema ainda é
    falso. A consulta passou a decidir pelo relógio.
  - Os quatro apontamentos: painel estático (etiqueta "sem item" e imunidade
    fantasma — mesma causa, falta de redesenho), "sem item" em ação básica,
    Medicina de Batalha sem puxar o fluxo do Tratar Ferimentos, e exclusão do
    grupo removendo todos os curandeiros.

- **`probe()` do Will (0.5.0) — o que a instalação dele realmente tem:**
  | ação | vias disponíveis |
  |---|---|
  | treat-wounds | `system-action` (existe `game.pf2e.actions.treatWounds`, como **função**) |
  | battle-medicine | nenhuma — **o PF2e 8.5 não registra `battleMedicine`** |
  | shield | `item:spell` e `spell` |
  Por isso a Medicina de Batalha passou a apontar para `treat-wounds`. E por
  isso a cascata de vias se justificou: a aposta numa chamada única teria
  quebrado em duas das três ações.

- **LIMITAÇÃO CONHECIDA, não corrigida (decisão pendente do Will).** O
  `treatWounds()` do sistema abre um diálogo e retorna ANTES da rolagem, então a
  imunidade é aplicada no início da atividade, não no fim. Pela regra isso é
  defensável — a janela de 1 hora começa quando o tratamento começa (A4) — mas
  se o jogador **cancelar** o diálogo, a imunidade fica aplicada sem ter havido
  tratamento. Remover é um clique na lista "em vigor". Alternativa, se o Will
  preferir: esperar o card de resultado no chat antes de aplicar. Mais correto,
  e mais frágil.

- **Terceira rodada de retorno (0.6.0 → 0.7.0, 2026-09-24).**
  - **O Escudo não encerrava porque a Sylveth não estava no combate aberto.**
    Diagnóstico do Will, e é A17 de novo, pelo outro lado: com encontro iniciado,
    quem expira efeitos é a passagem de turno, e um token fora da iniciativa não
    tem turno. Assim que ele a colocou no combate, funcionou. Não é defeito do
    módulo, mas **é** um caso que a documentação precisa nomear: efeito em quem
    está fora da iniciativa, durante um encontro, depende do refresh que a
    FASE 2 força — e a 0.6.0 passou a decidir pelo relógio, que cobre isso.
  - **"Sem item" no Tratar Ferimentos estava certo, e minha correção da 0.6.0
    estava errada.** O Will apontou: a ação exige Healer's Toolkit (ou
    substituto). Marcar a ação como "básica" e esconder a etiqueta escondia
    justamente o que importava. Revertido e substituído por requisitos de
    verdade.
  - Filtrar a lista de ações pelo que o personagem pode fazer, pedido dele.
  - Guarda contra imunidade dupla, virada em teste automatizado.

- **DECISÃO PENDENTE (G4) — quando a imunidade deve ser aplicada.** O Will
  perguntou se dá para aplicar a imunidade no momento em que o personagem
  **recebe os pontos de vida**, e se isso deixaria o sistema mais frágil. Três
  caminhos, com o custo de cada um, estão na resposta a ele. Resumo:
  - **A (hoje):** aplica ao iniciar a atividade. Certo pela regra (a janela de
    1 h começa no início), errado se o jogador cancelar o diálogo.
  - **B (recomendado):** aplicar quando o card de resultado chega ao chat.
    Não duplica nada do sistema, e cancelar o diálogo passa a não gerar
    imunidade. Custo: reconhecer o card certo.
  - **C (motor próprio):** rolar e aplicar a cura no módulo. Controle total,
    mas duplica Tratar Ferimentos inteiro — DCs, Ward Medic, Continual Recovery,
    Risky Surgery, Assurance, bônus do kit — e desalinha a cada versão do PF2e.
    É contra R5 e contra D1. **Não recomendo.**
  Aguardando a escolha dele antes de mexer.

- **A CONFIRMAR com o Will (dados do catálogo).** Ele citou **Rousing Splash** e
  **Glass Shield** como próximos testes. Não entrei com elas porque não tenho
  como conferir alcance e efeito na errata do AON daqui, e R8 manda a regra
  oficial ganhar da intuição. Assim que ele confirmar (ou mandar o texto), as
  duas entram como dado puro, no formato de `_modelo.json`.

- **DECISÃO TOMADA (G4) — a imunidade nasce no RESULTADO (0.8.0).** O Will
  escolheu amarrar a imunidade ao card de resultado no chat, e recusou o motor
  próprio. Implementado em `resolve.js` (`escutarResultado`) e no painel: o
  ouvinte entra depois do `announce` e antes da via, exige que a mensagem tenha
  **rolagem** (senão o card do anúncio da Medicina de Batalha passaria por
  resultado), e o carimbo de início continua sendo o do começo da atividade.
  Sem resultado em 3 minutos, nenhuma imunidade é aplicada e o painel diz isso.

- **Conferência de regras no AON (2026-09-24) — `research/06_regras_conferidas_aon.md`.**
  Dois erros meus caíram:
  - **`healers-tools` não existe.** O Remaster renomeou para `healers-toolkit`;
    o requisito do Tratar Ferimentos estava quebrado desde a 0.7.0, calado.
  - **Continual Recovery não muda o escopo**, só a duração. Eu tinha posto
    `scope: per-origin` no override — e o `condicoes.test.mjs` afirmava o meu
    erro, então passava. Lição: um teste escrito pela mesma cabeça que escreveu
    o código confirma a intenção, não a regra. O que pegou foi a fonte.
  - E a regra que resolve o escopo de tudo: **Temporary Immunity, Player Core
    pg. 408** — "Unless the effect says it applies only to a certain creature's
    ability, it doesn't matter who created the effect". O padrão é global; o
    possessivo é a exceção.

- **Catálogo em 8 entradas.** Entraram Glass Shield e Rousing Splash, as duas que
  o Will pediu. Duas decisões que vieram da pesquisa:
  - **O Shield Block ficou genérico.** Escudo e Glass Shield têm a mesma
    cláusula e são magias diferentes: bloquear com uma não pode recarregar a
    outra. Quem reage é declarado no catálogo agora.
  - **A imunidade do Rousing Splash recusa o EFEITO, não o lançamento**, porque
    ela é aos PV temporários e não à magia. E vive em flags, porque o sistema
    não publica efeito para ela — primeira entrada a exercitar esse caminho.

- **Pesquisa do Kineticist + Heal/Harm (0.9.0, 2026-09-24) — `research/07_kineticist_heal_harm.md`.**
  - **Impulses do Kineticist NÃO têm Range/Targets/Duration estruturados**, nem
    no AON nem no JSON do sistema. Todo alcance de impulse neste catálogo foi
    derivado da prosa, e cada entrada diz isso na sua `regra`. É fonte de erro
    conhecida, escrita onde vai ser lida.
  - **Seis impulses entraram**, as que têm imunidade ou recarga de verdade.
    Todas globais, pela regra de Temporary Immunity.
  - **Nenhuma impulse recarrega como o cantrip Escudo** — Hardwood Armor e Metal
    Carapace deixam usar Shield Block sem o feat, mas sem recarga. Nada a
    acrescentar ao motor de reação, o que era a hipótese do Will.
  - **Heal e Harm não geram imunidade.** Confirmado nas duas fontes.

- **Formato ganhou três coisas (0.9.0):** `variants` (uma entrada, várias
  formas), `targeting.healingType` com o estado novo `harmful`, e
  `maxTargets.all` para área sem teto.

- **A decisão que mais importa nessa parte: quem decide se a ação cura ou fere é
  o SISTEMA.** O adaptador chama `actor.isAffectedBy("vitality"|"void")` em vez
  de ler traits. Um **dhampir** tem `modeOfBeing === "living"`, não tem a trait
  `undead`, e mesmo assim é curado por void — quem olhasse o trait erraria
  exatamente no caso que aparece em mesa. O nome da propriedade no sistema
  continua `negativeHealing` mesmo depois do Remaster.

- **Primeiro teste completo em mesa (0.9.0 → 1.0.0, 2026-09-24).** A parte
  automática passou inteira: 0 falhas nas duas execuções, catálogo e cooldowns
  coerentes, régua igual à do sistema nas 14 linhas, `negativeHealing` correto
  (a Nyssara apareceu como void healing), imunidade global e agrupamento
  confirmados, e a recarga do Escudo soltando no tempo certo. Sete apontamentos
  do Will, e o log trouxe mais dois:
  1. **Ícone do Glass Shield ausente** — as imunidades sem efeito de compêndio
     viviam em flags, invisíveis. Corrigido: o módulo constrói o efeito.
  2. **Painel do Mestre não encontrado** no menu. Acrescentado log diagnóstico
     e `TrovadorAssistant.openGM()` como saída garantida.
  3. **Texto da imunidade misturava os escopos.** "Imune ao Tratar Ferimentos
     DE Sylveth" sugeria que outro curandeiro poderia tratar. O possessivo
     agora é só do escopo per-origin.
  4. **Cura não aplicada direto** — o Will aprovou o comportamento atual.
  5. **Efeito do Escudo não entrava na ficha** e (6) **Rousing Splash deixava
     imune sem dar os PV temporários**: o mesmo buraco, e era o **pedido 3
     original dele**, aberto desde o primeiro dia. O módulo passou a aplicar o
     efeito da ação nos alvos, e a imunidade só nasce se o efeito entrou.
  7. **Botão da ficha** alinhado ao do Shapeshift, mesma forma e posição.
  - *(do log)* **`cast()` recusado em silêncio era anunciado como sucesso** —
    "Cannot cast Harm: slot is already expended" seguido de "Harm resolved".
    Agora o sinal é o card de chat.
  - *(do log)* Sintaxe legada `-=chave` em updates de flag; some junto com o
    caminho de flags.

- **PENDENTE (dado):** Heroísmo, Acalmar e Impor as Mãos ainda não têm
  `effectUuid`, então o efeito delas não é aplicado automaticamente. Os
  arquivos existem no sistema (`spell-effect-heroism`, `spell-effect-soothe`,
  `spell-effect-lay-on-hands`); falta pegar os `_id`. Uma linha de JSON cada.

## Bloqueios / decisões pendentes (aguardando o Will)

- **FASE 3, primeira rodada de teste (2026-09-24): régua CONFIRMADA, três
  defeitos corrigidos na 0.3.1.** A medição do módulo bateu com a do sistema nas
  13 linhas, 4 diagonais deram 30 ft, e inimigos não apareceram em ações de
  aliado. Os defeitos, todos achados pelo teste e não por leitura de código:
  (1) alcance de toque vinha do reach de ATAQUE, então arma de alcance dobrava o
  toque; (2) aliados fora da party — Arlessa, Azzik e Nyssara, esta a 5 ft — não
  entravam no universo de alvos; (3) linha de efeito bloqueava aliados
  adjacentes, por traçar um único raio centro a centro.
- **FASE 3, segunda rodada (2026-09-24, 0.3.1): confirmada, com uma lição.**
  O Will rodou o teste com a personagem **Grande** e **Média**, e isso derrubou
  um diagnóstico meu: os 10 pés de toque da primeira rodada eram o reach correto
  de uma criatura Grande, não um defeito. Diagnóstico por leitura de código, sem
  o dado, erra assim — a troca para o alcance do corpo ficou por ser a medida
  certa, mas não corrigia nada.
  Confirmado funcionando: aliados fora da party entram (Nyssara, Arlessa e Azzik
  passaram a aparecer), adjacentes deixaram de sair como bloqueados, e a régua
  segue batendo com a do sistema nas 13 linhas, nos dois tamanhos.
  Dois defeitos novos, corrigidos na 0.3.2: o Ward Medic não escalava (as
  condições do catálogo só liam roll options, que fora de uma rolagem não trazem
  proficiência) e a linha de efeito ainda era severa com criaturas Grandes
  (traços saindo só do centro).
- **Dica do Will incorporada:** o campo **Alliance** da ficha tem quatro opções —
  membro do grupo, neutro, oposição e por ownership. O modelo do módulo agora
  está documentado em `party.js`: neutro não é aliado nem inimigo, não aparece em
  ação restrita a aliados, mas é considerado disposto e pode ser alvejado à mão.
- **FASE 3, terceira rodada (2026-09-24, 0.3.2): três execuções — Média,
  Grande e Média de novo.** Resultado:
  - **Régua: bate nas 13 linhas, nas três execuções.** Nenhuma regressão.
  - **Alliance confirmado.** Chrissy e Alisha aparecem como `opposition`, então
    o `aliado: false` que eu tinha visto antes estava certo o tempo todo. A
    Sylveth aparece como não-aliada dela mesma, que é a regra ("you don't count
    as your own ally"). Nada a corrigir.
  - **Ward Medic: NÃO TESTADO.** A Sylveth é `untrained` em Medicine, então o
    resultado "até 1 alvo" está correto e não exercita o escalonamento. Para
    validar de verdade é preciso um personagem **Expert ou melhor** em Medicine.
  - **Linha de efeito: indeterminado.** Alguns alvos seguem bloqueados
    (Mykhael e Nyssara a 10 ft, Alisha a 35 ft), de forma **consistente entre as
    execuções** — o que sugere geometria real, não instabilidade. Mas eu não
    enxergo a cena, então não dá para afirmar. Criada a função
    `TA3.parede("Nome")`, que nomeia as paredes que interceptam os raios, com
    coordenadas, se bloqueiam movimento e se são portas abertas.

- **FASE 3 FECHADA (2026-09-24, quarta rodada).** Os dois pontos em aberto
  caíram:
  - **Linha de efeito: verdadeiro positivo, confirmado.** `TA3.parede("Nyssara")`
    nomeou a parede `ZowKo81US2BOmvde`, de (2805, 1815) a (2310, 1856), que
    bloqueia movimento e não é porta — 25 de 25 raios barrados por ela. A prova
    definitiva foi do Will: ele **removeu e recriou a parede**, e o Mykhael mudou
    de `BLOQUEADA` para `livre` na mesma hora. A geometria responde à cena, e os
    bloqueios eram paredes de verdade. Nada a corrigir.
  - **Ward Medic: verificado fora do Foundry.** O teste em mesa não conseguia
    exercitar o escalonamento, porque a personagem é `untrained` em Medicine e
    "1 alvo" era o resultado certo. Criado `testes/condicoes.test.mjs`
    (`node testes/condicoes.test.mjs`), 15 asserções cobrindo a escada
    untrained/trained → 1, expert → 2, master → 4, legendary → 8, o "rank melhor
    também conta", roll options e spec sem escalonamento. Todas passam.
    **Continua valendo conferir uma vez em mesa** com alguém Expert+ em Medicine,
    porque o teste dublê não cobre a leitura do rank real da ficha.

- **Empacotamento corrigido.** Eu estava gerando dois zips e nomeando o segundo
  com a versão antiga; o Will instalou o errado uma vez e perdemos uma rodada.
  Agora existe `empacotar.py`, que gera **um** zip e avisa se houver outro .zip
  sobrando em `_instalar/`. Instalar a 0.3.0 e montar uma
  cena com: um alvo adjacente, um a **4 quadrados na diagonal** (tem de dar
  30 ft), um a 2 diagonais (15 ft normal, mas dentro de um alcance 10), um atrás
  de **parede sólida**, e um inimigo. Rodar `research/fase3-teste-alvos.js`
  (`await TA3.tudo()`). O que precisa bater: a régua do módulo igual à do
  sistema em todas as linhas, e cada alvo com o estado certo.

- **P7 — Instalar a 0.4.0 e rodar o roteiro da FASE 4.** O pacote está em
  `_instalar\trovador-assistant` (e o zip ao lado). Depois de arrastar por cima
  da pasta do módulo: **`sudo systemctl restart foundryvtt` e Ctrl+Shift+R** — o
  Foundry lê o manifesto na subida do serviço e o navegador guarda o JS antigo;
  foi assim que perdemos uma rodada na 0.3.0.
  1. Confirmar que o console diz `Trovador Assistant 0.4.0 pronto (pf2e)` e que
     aparecem as linhas "N ações no catálogo" e "N definições de cooldown".
  2. Abrir o painel pelos **três** caminhos: ficha, HUD do token, e o botão novo
     no menu de controles à esquerda (só o Mestre vê).
  3. No painel do Mestre, conferir que **os personagens dos jogadores não
     aparecem** na lista, e que aparecem ao marcar "incluir tokens de jogador".
  4. Colar `research/fase4-teste-cooldowns.js` no console e rodar
     `await TA4.roteiro("Curandeiro", "Outro curandeiro", "Paciente")` — ele
     imprime OK/FALHA para a imunidade global e para a por curandeiro.
  5. Escudo: lançar o cantrip e deixar expirar → **sem** recarga. Lançar e usar
     `TA4.shield()` → cantrip some e a recarga de 10 min aparece. Adiantar 10 min
     → a recarga some.
  6. Repetir o passo 4 com um **encontro aberto** e adiantar 1 h: é o reteste do
     A17.

- **P14 — Instalar a 1.0.0 e reconferir os sete pontos.** O roteiro é o mesmo
  (`research/TESTE.js`, `await TA.tudo(true)`), com dois itens novos na lista
  manual: **5b**, que é o efeito entrando na ficha, e o **7a** com o botão ao
  lado do Shapeshift. Se o painel do Mestre continuar sumido, mande a linha
  `painel do Mestre instalado...` (ou o aviso com a lista de grupos) que o
  console agora imprime.

- **P13 — TESTE CONSOLIDADO da 0.9.0.** Substitui P10, P11 e P12, que se
  acumularam sem teste em mesa. Instalar (arrastar,
  `sudo systemctl restart foundryvtt`, **Ctrl+Shift+R**), colar
  `research/TESTE.js` no console com o curandeiro
  selecionado e rodar `await TA.tudo()`. Ele confere sozinho: versão,
  catálogo (16 ações, 11 cooldowns), cooldown órfão, se dá para marcar alvo,
  a tabela de quem é curado por Curar e por Ferir, o filtro de requisitos,
  as vias de resolução, as três variantes do Curar, o autoteste da FASE 2 e a
  régua da FASE 3. Depois, `await TA.escrita("Alvo")` cobre o que leitura
  nenhuma cobre — aplica a recarga, confere o bloqueio, adianta o relógio e
  confere que soltou (ESCREVE e adianta 20 minutos). No fim imprime a lista do
  que só olho e clique resolvem, com dez itens. **Mandar o console inteiro** —
  foi o log, não o sintoma, que pegou os dois defeitos mais graves até agora.

  **Os roteiros antigos foram para `research/_antigos/` e não devem mais ser
  rodados** — `TESTE.js` é o único. A tabela de equivalência está no LEIA-ME de
  lá.

  *(A primeira versão deste roteiro NÃO cobria tudo. O Will perguntou se cobria;
  fui conferir item a item em vez de responder de memória, e faltavam cinco: a
  recarga do Escudo soltando com o tempo, o Rousing Splash duas vezes, a
  imunidade do Bálsamo do Oceano, a Medicina de Batalha puxando o diálogo do
  Tratar Ferimentos, e a expiração dentro de um encontro. Três viraram a bateria
  automática; duas viraram itens manuais. Lição: "consolidei os roteiros" não é
  o mesmo que "conferi a cobertura item a item".)*

- *(absorvido pelo P13)* P12 — Instalar a 0.9.0 e testar o par Heal/Harm. O teste que mais vale a
  pena, porque é o que o módulo passa a fazer e ninguém faz:
  1. Um personagem com **Heal** na ficha, com um aliado normal e, se der, um
     **dhampir** ou morto-vivo aliado na cena. Abrir o painel, escolher Curar:
     o aliado normal aparece elegível, e o de void healing aparece marcado como
     **"seria ferido"**, com o motivo escrito.
  2. Trocar para **Ferir** — os dois lados devem inverter.
  3. Trocar a **variante** (1/2/3 ações) e ver o alcance mudar: toque, 30 pés,
     e a emanação que seleciona todo mundo de uma vez.
  4. Se houver um Kineticist: **Bálsamo do Oceano** duas vezes no mesmo alvo
     dentro de 10 minutos → o segundo uso deve aparecer bloqueado, e o motivo
     deve nomear quem curou.
  5. Conferir que **Curar e Ferir não criam imunidade nenhuma** — se criarem, é
     defeito meu.

- **P11 — Instalar a 0.8.0.** O que mudou de comportamento e precisa de olho:
  1. **Imunidade no resultado:** resolver Tratar Ferimentos e **cancelar** o
     diálogo → o painel deve dizer que não aplicou imunidade, e o paciente
     continua tratável. Resolver e **rolar** → a imunidade nasce.
  2. **Tratar Ferimentos volta a aparecer** para quem tem kit e é treinado — o
     slug estava errado desde a 0.7.0, então ele pode ter sumido da lista.
  3. **Glass Shield e Rousing Splash** entraram no catálogo. Bloquear com Glass
     Shield **não** pode impedir de lançar Escudo, e vice-versa.
  4. **Rousing Splash:** lançar duas vezes no mesmo alvo dentro de 10 minutos →
     o segundo lançamento acontece, mas os PV temporários são recusados. É de
     propósito: a imunidade é aos PV, não à magia.
  5. Reconferir o Escudo **fora** do combate, agora que sabemos que o caso do
     teste passado era a personagem fora da iniciativa.

- **P10 — Instalar a 0.6.0 e reconferir os seis pontos.** Arrastar,
  `sudo systemctl restart foundryvtt`, **Ctrl+Shift+R**. Depois:
  1. **Alvo marcado (defeito novo, o mais importante):** resolver qualquer ação
     e confirmar que o alvo aparece **mirado** na cena. Antes não aparecia, e o
     console dizia `updateTokenTargets is not a function` — essa linha não pode
     mais existir.
  2. **Painel vivo:** com o painel aberto, dar um item a alguém → a etiqueta
     muda sozinha; remover uma imunidade → o alvo sai de "imune" sozinho.
  3. **Tratar Ferimentos** não deve mais mostrar etiqueta nenhuma (é ação básica).
  4. **Medicina de Batalha:** o chat deve mostrar o card da Medicina de Batalha
     E abrir o diálogo do Tratar Ferimentos.
  5. **Exclusão do grupo:** com dois curandeiros, tentar apagar a imunidade por
     QUALQUER caminho (painel de efeitos, aba de efeitos da ficha, HUD) → tem de
     abrir o pop-up, não apagar tudo. Confirmar sem marcar ninguém → não remove
     nada.
  6. **Escudo:** `TA5.recarga()` → `TA5.avancar(600)` → lançar → tem de
     **funcionar** desta vez.

- **P9 — Instalar a 0.5.0 e me mandar o `probe`.** ~~pendente~~ **FEITO** — ver
  a tabela acima.
- *(histórico)* P9: É o pedido mais importante
  desta rodada. Eu não consigo ler o `pf2e.mjs` da sua instalação daqui, então o
  motor de resolução tenta uma cascata de caminhos (ação registrada no sistema →
  item da ficha → magia → macro de compêndio) e usa o primeiro que existir.
  Depois de instalar (arrastar, `sudo systemctl restart foundryvtt`,
  **Ctrl+Shift+R**):
  1. selecione um personagem e rode no console `TrovadorAssistant.probe()`;
     mande a tabela. Com ela eu paro de adivinhar qual caminho o seu PF2e usa.
  2. cole `research/fase5-teste-resolucao.js` e rode `TA5.ajuda()`.
  3. **Teste do bloqueio (pedido 1):** `TA5.recarga()` → tente lançar o Escudo
     pela ficha → tem de ser **recusado**, com aviso. `TA5.avancar(600)` → tente
     de novo → tem de funcionar.
  4. **Teste do agrupamento (pedido 4):** dois curandeiros usando Medicina de
     Batalha no mesmo paciente → **um ícone só** no painel de efeitos, e
     `TA5.grupo("Paciente")` listando os dois com relógios separados. Botão
     direito no ícone → a janela de remoção por curandeiro.
  5. **Resolver (pedido 3):** abra o painel, escolha uma ação e um alvo, clique
     em Resolver. Se aparecer "não encontrei como resolver", é o probe que
     resolve — me mande.

- **P5 — Publicar no GitHub.** O repo local está pronto; falta criar
  `AStormeye/trovador-assistant` e dar push (só o Will tem as credenciais).
  Decidir público vs privado: o repo carrega a spec e a pesquisa inteiras.

- ~~**P4 — instalar e verificar a 0.1.0.**~~ **FEITO (2026-09-18):** adaptador
  `pf2e`, `inert: false`, e as três settings do sistema corretas. FASE 1 fechada.
- ~~**P6 — Instalar a 0.2.0 e verificar.**~~ **FEITO (2026-09-24): funcionando.**
  O pedido 5 está resolvido. Instruções originais abaixo, para referência:
- *(histórico)* Instalar a 0.2.0 e verificar. Arraste `_instalar\trovador-assistant`
  por cima da pasta do módulo, como na 0.1.0, e recarregue o mundo. Depois:
  1. rodar o **autoteste** (Configurar → Trovador Assistant → *Rodar autoteste*)
     fora de combate e com um encontro aberto;
  2. o teste que fecha o pedido 5 — **encontro aberto**, efeito de 1 h num ator,
     adiantar 1 h no calendário do Eion: o efeito tem de **sumir**. Antes da
     0.2.0 ele ficava;
  3. confirmar que uma rodada de combate continua expirando efeitos de 1 rodada
     no momento certo (a guarda do `roundTime`);
  4. confirmar que **não** aparece `socketlib | Failed to register socket for
     module 'trovador-assistant'` — é aqui que o `"socket": true` é exercitado
     pela primeira vez.

- ~~**P1 — Nome do módulo.**~~ **RESOLVIDO (2026-09-18):** pacote
  "Trovador - Assistant Module", module id `trovador-assistant`, título
  "Trovador Assistant". Congelado (D5).
- ~~**P2 — Recorte do catálogo do MVP (G3).**~~ **RESOLVIDO (2026-09-18):** a v1
  leva **seis** entradas, escolhidas por *variedade de forma*, não por cobertura —
  cada uma exercita uma parte diferente do `ActionSpec`:

  | Entrada | O que ela prova no formato |
  |---|---|
  | Treat Wounds | rolagem com DC escolhido, multi-alvo (Ward Medic), imunidade **global**, atividade de 10 min |
  | Battle Medicine | o contraste **per-origin**, modo de combate (1 ação), `override` por feat do alvo |
  | Refocus | atividade de 10 min **sem alvo e sem rolagem**, repetível até o teto do pool |
  | Shield / Shield Block | cooldown disparado por **reação**, e a recarga de 10 min |
  | Heroism | alcance **toque** (= reach desarmado), buff de 10 min, **sem** imunidade |
  | Soothe | alcance **30 ft**, alvo **willing**, cura + buff, **sem** imunidade |

  As duas últimas existem para provar o caso negativo: o motor **não** pode
  inventar cooldown onde a regra não tem. O restante (Lay on Hands, Bless com
  aura/emanação, Demoralize, Treat Poison por evento, atividades de exploração)
  fica na FASE 7.
- ~~**P3 — Escopo das imunidades de cura.**~~ **RESOLVIDO (2026-09-18):** o Will
  confirmou **regra padrão**. Treat Wounds = imunidade **global** de 1 hora (10 min
  e per-curandeiro só com Continual Recovery); Battle Medicine = imunidade
  **por curandeiro** de 1 dia (1 hora se o paciente tem Godless Healing). Sem
  variante de mesa. Ver A3 e `research/02_regras_pf2e.md` §1–2.


---

## 2026-11-13 — Encerrar o Dia (nova rotina)

Spec e plano no projeto Eion (`Eion_Spec_Rotina_Fim_de_Dia_2026-11-13.md`,
`Eion_Plano_Impl_EncerrarDia_MVP1_2026-11-13.md`). Só o Mestre inicia; MVP-1
resolve central (sem socket).

- **1.7.0-a FEITO:** esqueleto — botão no menu do Mestre, `api.encerrarDia`,
  painel `EncerrarDiaPanel` (Tela 1: party + membros), settings + i18n. Novos
  `core/FimDeDia.js` e `apps/EncerrarDiaPanel.js`. Suíte 11 verde.
- **1.7.0-b FEITO:** Tela 2 (comida) — Rations/itens marcados, consumir, efeito
  dedicado "Faminto" (fatigued via GrantItem) + contador `dias_sem_comer`,
  permissão do Mestre = alimentado. `comida.js` + métodos no PF2eAdapter.
  Suíte 11 verde. Teste de mesa pendente (forma do Effect/GrantItem).
- **1.7.0-c FEITO:** fecho — descanso nativo (`restForTheNight`, confirmado que
  não avança o relógio), avanço p/ a manhã (`TimeService`), `openDayNotes`
  defensivo e resumo no chat. `core/FimDeDia.js`.
- **1.7.0-d FEITO:** dano de inanição 1/dia após `mod.Con+1` dias, devolvido ao
  comer. **MVP-1 código-completo** (1.7.0, suíte 11 verde).
- **Pendências:** (1) fork precisa de `openDayNotes`; (2) teste de mesa:
  Faminto/GrantItem, applyDamage, restForTheNight, avanço do relógio;
  (3) empacotar+instalar. **MVP seguinte:** vigília & barra de descanso.

- **1.8.0 FEITO (vigília & descanso / MVP-3):** Tela 3 do painel — marcar vigias,
  cálculo da noite mínima (R·W/(W−1)), barra de preenchimento reordenável,
  "não recupera" abaixo de 8h, e o fecho avançando pela duração da noite +
  restForTheNight só para quem recupera + resumo com a escala. CSS da barra.
  Suíte 11 verde. Pendências seguem: openDayNotes no fork, teste de mesa,
  instalar/commitar.

- **1.8.1 FEITO (teste ao vivo + 2 correções):** rodei a rotina no mundo do Will
  (navegador do Claude). PASS em tudo que importava: painel renderiza a Tela 1
  (party "Grupo do Mar de Areia", 7 membros); round-trip Faminto→fatigued (UUID
  resolve, aplica e reverte ao comer, contador de dias); openDayNotes abre o
  CalendarDayViewer. Dois bugs achados e corrigidos:
    1. **Provedor de calendário.** `calendars.js` detectava `EionDayNight` (sem
       `.calendar`) e caía no gregoriano (`0118-07-18`). Agora usa
       `PhilsDayNightCycle.calendar.formatDate(getDate(wt))` → `12. Nestbarda 120`.
       Corrigido e repackado (1.8.1, suíte 11 verde).
    2. **Corrida do openDayNotes no fork.** O init original reatribui
       `window.EionDayNight = api` no ready async, apagando o openDayNotes v1.
       Entregue `eion-open-day-notes.js` v2 (reanexo pós-ready). Falta o Will
       colar no fork (está em Z:\, fora do meu alcance de escrita).
  NÃO rodei o "Concluir" destrutivo (avançaria o relógio do mundo + descansaria
  a party inteira) — aguarda OK do Will. Pendências: instalar 1.8.1, colar o
  openDayNotes v2, teste de mesa do fluxo completo, commitar.
