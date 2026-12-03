# Changelog — Trovador Assistant

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).

## [1.9.4] — 2026-11-23
### Corrigido
- Botão do Assistant na barra de controles da cena (o ícone sem contorno ao lado do campo de Region): a máscara da marca recortava o botão inteiro. Ele volta a ter 32×32, fundo escuro e contorno laranja, como o "End the Day".

## [1.9.3] — 2026-11-23
### Corrigido
- Botão do HUD do token: medido no Foundry v14, o tamanho vem do `.control-icon` nativo (igual aos vizinhos) e o contorno laranja passou a 2 px com anel escuro, bem visível.

## [1.9.2] — 2026-11-23
Botão do cabeçalho da ficha.

### Alterado
- O botão "Assistant" no cabeçalho das fichas agora herda cor e tamanho de fonte dos demais botões do cabeçalho (antes era laranja e menor).

## [1.9.1] — 2026-11-23
Correção visual do botão do HUD do token.

### Corrigido
- O botão do Trovador Assistant no HUD do token aparecia sem borda e vazando do anel de ícones. Ele agora tem tamanho (36 px), fundo e borda próprios, na identidade do Shapeshift e do Fast Maps, em vez de depender do estilo nativo de `.control-icon`.

## [1.9.0] — 2026-11-23
Ícones próprios para os efeitos do Encerrar o Dia e para a reserva do módulo.

### Adicionado
- Arte própria em `assets/` para Faminto, Alimentado, Permissão do Mestre, Descanso insuficiente, Vigília, Reserva e os dois marcadores do painel do Mestre.

### Alterado
- O efeito Faminto passa a usar `faminto.webp` no lugar de `icons/svg/degen.svg`, e o ícone de reserva usa `reserva.webp` no lugar de `icons/svg/aura.svg`.

## [1.8.1] — 2026-11-13
Correção: a data de Eion agora aparece no resumo/formatação (antes caía no
calendário gregoriano nativo).

### Corrigido
- **Provedor de calendário `eion-day-night`.** Ele detectava `EionDayNight`
  (a API de timelines/luas, que NÃO tem `.calendar`) e chamava um
  `calendar.format()` inexistente, então `formatar()` caía no fallback nativo
  (gregoriano, ex.: `0118-07-18`). Agora detecta `PhilsDayNightCycle` /
  `dayNightCycle` (a UI do relógio, que TEM `.calendar`) e escreve a data com
  `calendar.formatDate(calendar.getDate(worldTime))` → ex.: `12. Nestbarda 120`,
  igual ao widget. Verificado ao vivo no mundo do Will.

### Notas
- A corrida do `openDayNotes` no fork (Eion Day&Night Cycle) tem correção
  permanente separada: `eion-open-day-notes.js` v2 (reanexo pós-ready).

## [1.8.0] — 2026-11-13
Vigília & descanso na Rotina de Fim de Dia (o MVP-3 da spec).

### Adicionado
- **Tela 3 — vigília & descanso.** Depois da ceia, o Mestre marca quem fica de
  guarda; o painel calcula a NOITE mínima para todos descansarem 8h
  (`noite = R·W/(W−1)`, `turno = R/(W−1)`) e desenha a BARRA de preenchimento,
  reordenável (↑/↓, auto-escala na ordem da party). Com 1 vigia só, ele não
  recupera (aviso); sem vigília, noite de 8h. Ao **Concluir**: avança o tempo
  pela duração da noite, roda o `restForTheNight` só para quem recuperou, abre
  as anotações e sussurra o resumo (ceia + escala + quem não recuperou).
  Decisões do Will: 8h para todos (mortos-vivos inclusive), e abaixo de 8h não
  recupera.

### Testes
- Suíte 11 verde.

## [1.7.0] — 2026-11-13
Rotina de **Encerrar o Dia** (ceia + descanso), pedida pelo Will. Fatiada em
sub-etapas; esta seção cresce a cada fatia.

### Adicionado
- **1.7.0-a — esqueleto.** Botão "Encerrar o Dia" no menu de controles do
  Mestre (segundo botão, ao lado do painel do Mestre) e `api.encerrarDia` para
  o calendário chamar depois. Painel `EncerrarDiaPanel` (Tela 1): escolher a
  party operante e marcar quais personagens entram na rotina. Settings novas:
  hora da manhã seguinte, horas de descanso (8), companheiros comem, abrir
  anotações do dia, avançar o tempo ao encerrar; e a lista interna de alimentos
  extra. Só o Mestre inicia.
- **1.7.0-b — comida.** Tela 2 do painel: por personagem, gastar Rations (ou
  item marcado como alimento na lista configurável), ou o Mestre declarar
  **alimentado** (permissão = comeu no dia), ou assumir a **penalidade** — que
  aplica o efeito DEDICADO **"Faminto"** (concede *fatigued* via GrantItem
  resolvido em runtime) e incrementa `dias_sem_comer`. Comer e permissão zeram
  o contador e removem o Faminto. Novo `adapters/pf2e/comida.js`; métodos finos
  no `PF2eAdapter`. O dano de inanição (1/dia após mod.Con+1) fica na 1.7.0-d;
  avançar o tempo + "Rest for the Night" + anotações, na 1.7.0-c.
  *Teste de mesa pendente:* a forma do Effect e o GrantItem da condição.
- **1.7.0-c — fecho da rotina.** Ao concluir a ceia: **descanso** pela rotina
  nativa `game.pf2e.actions.restForTheNight` (confirmado na fonte do pf2e:
  recupera PV/condições/magias e NÃO mexe no relógio); **avanço do tempo** para
  a próxima manhã (hora configurável, unidades lidas do calendário via
  `TimeService`); abertura das **anotações do dia** (`EionDayNight.openDayNotes`,
  defensivo) e **resumo** sussurrado ao Mestre. Orquestrado em `core/FimDeDia.js`.
- **1.7.0-d — inanição.** `marcarSemComer` passou a aplicar **1 de dano por dia**
  depois de `mod. Con + 1` dias sem comer (AoN), acumulado em `dano_fome` e
  **devolvido ao comer** (modela o "não cura até comer"). Fecha o **MVP-1**
  (resolução central pelo Mestre; vigília & barra de descanso ficam para um
  MVP seguinte). *Teste de mesa pendente:* `applyDamage`, `restForTheNight` e o
  avanço do relógio em mesa.

### Dependências (pendente)
- Para as anotações abrirem, o fork **Eion Day&Night** precisa expor
  `window.EionDayNight.openDayNotes(worldTime?)`. Sem isso, o resto da rotina
  funciona e só as anotações não abrem.

### Testes
- `i18n.test.mjs`: `foodExtra` entra na lista de estado interno (sem UI), como
  `pendingQueue` e `catalogOverrides`. Suíte: 11 verdes.

## [1.6.2] — 2026-10-29
Mesa de 28/10. O log da sessão mostrou que a remoção da imunidade **não partiu
do módulo** — e a investigação achou por quê.

### Corrigido
- **O clique direito na imunidade deixou de ser interceptado no PF2e 8.6.1.**
  O sistema passou a desenhar o painel de efeitos num elemento novo
  (`#pf2e-effects-panel`, no meio da tela) e deixou o antigo (`#effects-panel`,
  na coluna direita) no lugar, vazio. Nosso ouvinte se prendia à raiz que o
  gancho `renderEffectsPanel` entregava, e ficou preso ao elemento velho.
  Conferido na mesa: o antigo tinha a marca `taLigado`, o vivo não tinha
  ouvinte nenhum. **Nada quebrou e nada apareceu no log** — a interceptação só
  parou de acontecer, e o clique direito voltou a apagar a imunidade direto.
  Agora a escuta é no DOCUMENTO, em captura: chega antes de qualquer
  descendente por regra do DOM, não por ordem de registro, e deixa de importar
  onde o sistema desenha o painel. De quebra passa a cobrir a aba de efeitos da
  ficha e o HUD do token, que nunca estiveram cobertos.
- **Cancelar passou a cancelar.** O pop-up existe para desempatar entre
  curandeiros; com um só não há empate, e abrir uma janela cuja resposta não
  muda nada é pior que não abrir — foi o que o Will viu, cancelando enquanto a
  imunidade sumia. Grupo de uma entrada agora segue o caminho de qualquer
  efeito do Pathfinder (o clique direito apaga, como em todos os outros).
  Acima de uma, a exclusão é barrada e quem decide é a janela.
- **De quem é o efeito** era procurado só no token selecionado e no personagem
  do usuário. O Mestre costuma não ter personagem nem token selecionado ao
  olhar a ficha de alguém, e aí a busca voltava vazia e o clique escapava.
  Agora procura também nas fichas abertas e, por último, no diretório.

### Compatibilidade
- `verified` do PF2e passou de 8.5.0 para **8.6.1**, que é a versão da mesa.

### Testes
- Um teste novo tranca a forma: a escuta tem de ser no documento e em captura,
  sem gancho de render de painel. É um defeito que não quebra nada e não
  aparece no log, então o que o protege não pode ser a próxima sessão de jogo.

## [1.6.1] — 2026-10-23
Pendência A1 da síntese de 23/10.

### Corrigido
- **Magia conjurada pelo Assistant sem gastar o espaço** (Haste na mesa de
  22/10). Quando a entrada de conjuração do PF2e recusava (sem espaço, sem
  Ponto de Foco, sem uso inato), a cascata seguia para a via `item`, que
  postava o card da magia de graça e aplicava o efeito. Agora a recusa do
  sistema é final: nada entra (nem efeito, nem imunidade, nem Destiny) e o
  painel avisa. A via `item` também não serve mais de atalho para magia com
  entrada de conjuração.
- Com a mesma magia em mais de uma entrada (ou preparada duas vezes), conjura
  primeiro a cópia que ainda tem espaço/uso.

### Testes
- `testes/conjuracao.test.mjs` (novo): com espaço gasta, sem espaço recusa e
  não posta card.
- Testes de catálogo, efeitos e manobras atualizados para a regra de rótulo da
  1.6.0 (nome escrito vale como rótulo). Goblin Song fica como pendência da
  FASE 10b (recarga por grau).

## [1.6.0] — 2026-10-23
Correções da mesa de 2026-10-22 (FASE 11).

### Adicionado
- **Uso pela ficha** (`promptOnUse`): usar a ação na ficha abre a caixa de
  escolhas — variante, alvos, Destiny — e aplica sem repostar o card.
- **Pergunta de Sustentar no início do turno**: lista os pronunciamentos vivos;
  habilidades de Sustentar grátis (`sustain.free`) e "sustenta todos"
  (`sustain.all`) aparecem quando o personagem as tem.

### Corrigido
- Efeito sem origem gravada (arrastado do chat) não gera mais duplicata com o
  aplicado pelo Assistant.
- **Oferta de salvaguarda do par montado disparava várias vezes**: o save que a
  oferta rolava oferecia de volta (Rih'la → Kesh → Rih'la...), e o Mestre e o
  jogador perguntavam juntos. Agora a rolagem da oferta é marcada e não oferece
  de novo, cada mensagem pergunta uma vez só, e só UM cliente pergunta (o
  jogador dono on-line; sem ele, o Mestre ativo).
- **Nomes em minúscula ("haste")**: rótulo escrito por extenso no catálogo caía
  no id. Agora vale o próprio rótulo.
- **Coesão dos nomes**: termos de jogo em inglês nas duas línguas (regra do
  projeto), a interface segue em português. "imune a Immune to Guidance" e
  "imune a Imunidade ao Desmoralizar" viraram "imune a Guidance" / "imune a
  Demoralize" (campo `short` nas recargas: nome da ação × nome do efeito).

## [1.5.0] — 2026-10-21
FASES 9a e 9b — o motor aprende o que o Hieromancer (Eion) pedia, sem saber que o
Hieromancer existe. Tudo genérico; o catálogo da classe mora no `eion-homebrew`.

### Adicionado
- **Catálogo de outros módulos.** `api.catalog.registrar(fonte, dados)` e
  `api.cooldowns.registrar(fonte, dados)`, no mesmo formato dos arquivos de
  `data/`. O hook `trovador-assistant.ready` avisa quando registrar; `api.ready`
  diz se já passou.
- **`targeting.filters`**: condições que o alvo precisa cumprir, com o motivo
  escrito no dado ("não é Anointed por você"). Formas novas de `when`:
  `!` (negação), `target-is-origin`, `target-effect-from-origin:<slug>`,
  `target-same-deity`, `target-trait:<t>`, `target-condition:<slug>`.
- **`targeting.rangeScaling`** (alcance que um feat aumenta) e
  **`maxTargets.formula`** (o número sai da ficha).
- **Variantes trocam mais que o alvo**: efeito, cooldowns e o que mais
  declararem (Blessing × Malediction).
- **Imunidade que nasce no FIM de um efeito** (`anchor: "effect-end"` +
  `watchEffect`). Ouve o efeito apagado e o vencido-não-apagado; só o GM eleito
  escreve.
- **`basis: "turn"`**: recarga até o fim do turno, medida pelo próprio sistema
  (efeito de duração 0, `turn-end`).
- **Efeito da ação**: `effectTo: "origin"`, `effectValueFrom`,
  `effectPerOrigin`, `effectExclusive: "per-origin"`.
- **Via `check`**: teste de perícia contra uma CD do alvo pela estatística do
  sistema, com `outcomes` por grau.

### Adicionado (9b — Destiny e Sustentar)
- **Destiny** (`destinies` no ActionSpec + `destinyOf` na variante): ao
  resolver, o painel pergunta qual Destiny (ou nenhuma) e, se ela pede, o
  aliado. Passos: `apply` (primary/secondary/origin, `follow` para seguir a
  instância), `join` (o aliado entra na ação principal), `strike` (abre a
  Strike do sistema com a arma favorita; o grau aplica `outcomes`), `note`.
- **Sustentar** (`sustain.maxSeconds`): cada efeito aplicado leva a marca da
  instância; o rodapé do painel mostra um botão por instância viva. Sustentar
  reescreve o `start` dos efeitos (o sistema continua dono da expiração),
  recusa o mesmo turno do Pronounce, uma vez por turno e além do teto, e repete
  a Destiny com nova escolha de aliado.

### Adicionado (FASE 10 — catálogo comum)
- **45 magias de buff** do Player Core 1 e 2 (`spell-buffs.json`), com o efeito
  oficial do sistema: Guidance (imunidade de 1 h), composições do Bard, Bless,
  Bit of Luck (imunidade de 24 h), Haste, Enlarge, Fly, Resist Energy...
- **Scare to Death, Pointed Question, Goblin Song** (`skill-actions.json`).

### Corrigido
- Item sem `system.slug` (homebrew) agora casa pelo slug do nome.

## [1.4.6] — 2026-09-28
Rodada com a 1.4.5 na mesa, combate novo, treze criaturas — uma delas a 25 pés
de altura. Dois defeitos meus, os dois da mesma família: o código estava certo
e no lugar errado.

### Corrigido
- **O tamanho ficou do lado errado do portão do Mestre.** Na 1.4.5 o bloco que
  reprova alvo grande demais escorregou para DEPOIS do `if (!game.user.isGM)`,
  e com isso o jogador parou de ver "grande demais" — a Bulette aparecia
  apenas como fora de alcance. Tamanho **não é conhecimento oculto**: o
  personagem olha para ela e vê que é gigante, e recusar a manobra sem dizer
  por quê esconde dele o que os olhos dele já sabem. A imunidade é o contrário,
  e é por isso que ela fica do outro lado. Um teste novo agora tranca a ordem
  das duas metades, porque este defeito não quebra nada nem aparece no log —
  a linha simplesmente some.
- **As artes só apareciam em metade das recargas.** As três que têm
  `effectUuid` — Tratar Ferimentos, Medicina de Batalha, Escudo — vêm prontas
  do compêndio e nunca passam pela fila de ícones, então continuavam com o
  desenho do sistema: a imunidade ao Tratar Ferimentos ficava com o ícone do
  saco de dormir, que é o da própria ação. Era a mesma confusão que as artes
  vieram desfazer, na metade do problema que eu não tinha olhado. O que se
  copia do compêndio é uma cópia que vai para a ficha; trocar o ícone dela não
  toca no compêndio.

### Confirmado em mesa
- **A régua enxerga elevação, e com a diagonal do Pathfinder.** A Manticore a
  25 pés de distância e 25 de altura foi medida como **35 pés** — que é a conta
  do PF2e (5, 10, 5, 10, 5), não os 37,5 que a régua genérica do Foundry dá.
  Ela fica fora do alcance de 30 pés do Desmoralizar, corretamente.
- **A marca renderiza e é tingida.** Máscara resolvida, `currentColor`
  aplicado, o alaúde legível no cabeçalho da ficha. Era o único item da 1.4.5
  cujo defeito seria silencioso.
- **O painel do jogador não vazou uma imunidade sequer**, e o requisito de mão
  livre barrou as quatro manobras com a mensagem certa.
- **Nenhum falso positivo de imunidade por traço**: o Will-o'-Wisp é imune a
  `magic` e o Desmoralizar continuou oferecido contra ele, que é o certo — o
  traço da ação é mental, não mágico.
- **"Nada em vigor" sumiu quando há selos**, e as três seções aparecem na ordem
  alfabética pedida.

## [1.4.5] — 2026-09-28
As artes entraram. O módulo deixa de pedir emprestado o ícone de quem causou a
coisa e passa a ter os seus.

### Adicionado
- **Oito artes próprias**, geradas pelo Will e convertidas para as dimensões
  medidas na instalação (256×256 para efeitos, que é o padrão do núcleo do
  Foundry): `imunidade` cobrindo as oito imunidades de alvo, `recarga` para
  Escudo, Escudo de Vidro e Renascer em Pedra Viva, `saciedade` para a Colheita
  Fresca, `montado`, `fundido`, o `icone` e a `capa` do manifesto.
- **`fundido.webp` veio de graça.** O Will gerou uma arte a mais, de duas
  silhuetas humanas fundindo numa só. Ela não é uma variante da montaria — é
  exatamente o Fundir-se no Eidolon, que entrou na 1.4.4 e ainda não tinha
  desenho. Entrou como está.
- **`marca.svg`**, o alaúde do ícone em vetor monocromático, agora no botão da
  ficha e na ferramenta do Mestre. Ela entra como MÁSCARA no CSS, não como
  `<img>`: a barra de controles tinge o ícone conforme o estado, imagem não se
  deixa tingir, e `currentColor` faz a marca herdar a cor exatamente como o
  glifo do Font Awesome herdava.

### Corrigido
- **A ordem de escolha do ícone estava invertida, e isso anulava as artes.**
  O `img` declarado era o TERCEIRO da fila, atrás do item que foi usado — ou
  seja, a imunidade ao Escudo sempre ficaria com o ícone do Escudo, e as artes
  novas nunca apareceriam. Era o defeito que elas vieram consertar. Declarar um
  `img` é escolha deliberada de quem escreveu a definição; herdar do item é o
  que se faz na falta dela, então o `img` passou para primeiro.

### Notas de desenho
- **A marca perdeu o buraco de ressonância de propósito.** Com ele, a 16 px,
  a silhueta lia como o algarismo 6 — comparei as três variantes ampliadas lado
  a lado e a diferença não é sutil. O furo é a primeira coisa que a redução
  transforma em ruído. O que sustenta o desenho é a proporção: caixa em pera,
  braço com quase metade da altura, e o cravelhame dobrado para trás, que é o
  traço que nenhum outro instrumento tem.
- **Os cinco marcadores foram conferidos a 28 px** antes de entrar, que é o
  tamanho em que vivem no painel. O risco que eu tinha apontado — imunidade e
  recarga se confundirem — não se confirmou: a cúpula clara e fria contra o
  anel âmbar e angular se separam bem na miniatura.
- **Um teste novo confere que toda arte declarada existe no pacote.** O modo de
  falhar aqui é traiçoeiro: caminho errado não quebra nada, só troca o ícone
  pelo genérico — ou, no caso da marca, deixa o botão INVISÍVEL, porque máscara
  que não carrega não pinta nada.

## [1.4.4] — 2026-09-28
Rodada com a 1.4.3 instalada, dois clientes e combate. Cinco itens do Will,
três deles de regra.

### Corrigido
- **"Nada em vigor" aparecia por cima dos ícones.** A seção ganhou duas metades
  na 1.4.3 e a linha de vazio continuou falando só pela primeira: o painel dizia
  que nada estava pegando e mostrava, no mesmo fôlego, o ícone do Kesh logo
  abaixo. Agora ela só aparece quando as duas metades estão vazias.
- **A token da montaria some de verdade — desta vez conferido no lugar certo.**
  A 1.4.2 já punha `alpha: 0` e o mestre continuou vendo o bicho. Medindo no
  Foundry da mesa: o `alpha` do documento vai direto para o mesh, então zero
  apaga mesmo — o par da cena é que tinha sido montado ANTES da 1.4.2 e não
  carregava o registro novo. Duas consequências: (a) `esconder` agora cala
  também o NOME e as BARRAS da token, que são filhos separados e continuavam
  aparecendo no hover; (b) existe um reparo no arranque que conserta os pares
  montados por versões anteriores, porque pedir que a mesa desmonte e monte de
  novo é transferir para ela um trabalho que é do código.
- **A imunidade da criatura sumiu do painel do jogador.** Pedido do Will, e é
  decisão de jogo, não de interface: *"os personagens não sabem dessa
  imunidade"*. O esqueleto não tem placa dizendo que é imune a mental;
  descobrir custa uma ação, e esse custo é o jogo. Agora só o Mestre vê o
  motivo — e, para ele, o alvo **não fica bloqueado**, porque ele precisa poder
  resolver a ação perdida do jogador. As recargas do módulo seguem visíveis e
  bloqueando para todos: aquilo o personagem sabe, ele lembra que acabou de
  tratar aquele ferido.

### Adicionado
- **Exceções ao limite de tamanho.** O Titan Wrestler compra o segundo degrau,
  e o terceiro com Atletismo lendário. O limite deixou de ser um número no JSON
  e passou a ser um número com exceções declaradas ao lado, avaliadas pelas
  mesmas condições do resto do catálogo — o próximo feat que mexer nisto entra
  como dado, não como código. Fui ler o compêndio antes de escrever, e ainda
  bem: **esta edição do feat inclui Reposicionar**, que a anterior não incluía.
- **Fundir-se no Eidolon (Invocador).** A mesma máquina da montaria com os
  papéis trocados: quem fica com a token é o EIDOLON, quem some é o invocador.
  A diferença que importa é uma frase da regra — *"You can't be separately
  targeted while you are melded into the eidolon"* —, e por isso o par **não
  pergunta** quem leva o dano, a salvaguarda ou o efeito: vai tudo para o
  eidolon, com os atributos dele. Também não há penalidade de Reflexos, que é
  do cavaleiro montado, nem limite de tamanho, que é de montaria.

## [1.4.3] — 2026-09-28
Rodada de teste com dois clientes abertos ao mesmo tempo — jogador e Mestre,
em combate, com inimigos na cena. Achou duas coisas que nenhum teste anterior
podia achar.

### Corrigido
- **A CD nunca era desenhada. Para ninguém.** O `<span class="ta-cd">` era
  montado na linha do alvo e **descartado**: a variável ficava pronta e não
  entrava no HTML. O estilo existia, a tradução existia, a decisão
  Mestre-vê-número/jogador-vê-"?" existia — e a linha nunca chegou à tela, nem
  do Mestre. Ficou invisível desde a 1.2.0 porque só se percebe com um inimigo
  na cena, e todo teste até aqui foi feito sem inimigos.
- **Desmoralizar era oferecido contra um esqueleto.** O Skeleton Guard é imune
  a `mental`; Desmoralizar tem os traços mental, emotion e fear. O painel
  listava o esqueleto como alvo **elegível**, sem uma palavra. A causa é a
  forma da imunidade no PF2e: ela é um predicado
  `or: [damage:type:mental, and: [item:type:effect, item:trait:mental]]` —
  bloqueia DANO mental e EFEITOS com o traço mental. Uma condição solta
  (Frightened) não carrega traço nenhum, então `isImmuneTo(condição)` responde
  "não é imune" e, pelo modelo dele, está certo: o traço mora na AÇÃO, e a ação
  não é um item que o sistema veja chegando. É lacuna real do sistema.
  Agora as ações declaram os traços impressos e `imuneAosTracos` monta a
  pergunta na forma que o predicado do PF2e entende — quem responde continua
  sendo o sistema. Conferido na mesa: esqueleto imune, manticora não, e nenhum
  falso positivo com traços inócuos.
- **Desmoralizar era oferecido contra uma Bulette.** Ela é `huge`, a Rih'la é
  `med` — dois degraus. As cinco manobras dizem, todas, *"The target can't be
  more than one size larger than you"* (conferido no compêndio do próprio
  sistema, inclusive o Disarm, que eu lembrava sem o limite e tem). O painel
  não olhava tamanho. Agora `maxTargetSizeDiff` mora no `targeting` e a linha
  diz quantos degraus acima o alvo está.
- **As cinco manobras eram oferecidas a quem está sem mãos livres.** Requisito
  impresso nas cinco — e a Rih'la estava com ZERO na hora do teste. Virou a
  condição `free-hand`; o Reposicionar aceita a alternativa impressa
  (`holding-grapple`), porque quem já segura a criatura é o caso comum da ação.
- **…e a arma de manobra dispensa a mão, que é o outro lado da mesma regra.**
  Levantado pelo Will assim que a exigência entrou, e ele está certo: os traços
  Disarm, Shove, Trip, Grapple e Ranged Trip dizem, cada um, *"você pode usar
  esta arma para <manobra> MESMO SEM UMA MÃO LIVRE"*. Exigir a mão sem a
  exceção proibiria o chicote de desarmar — a coisa para a qual aquela arma
  existe. O ALCANCE dessa exceção já valia desde a 1.2.0 (`alcanceDeManobra` lê
  o mesmo traço e trata `ranged-trip` como incremento de alcance, não reach);
  faltava a metade da mão. Conferido na mesa: o Demétrius, com Mambele e zero
  mãos livres, passa a poder Desarmar e continua bloqueado nas outras três.
  A condição é `maneuver-weapon:`, deliberadamente separada de `weapon-trait:`:
  aquela recusa arma sem proficiência, porque o traço Aparar exige treinamento,
  e os de manobra não exigem nada — reusá-la acrescentaria à regra um requisito
  que ela não tem. E o Reposicionar não ganhou exceção de arma porque **não
  existe traço `reposition`** (conferido em `CONFIG.PF2E.weaponTraits`, não de
  memória — foi memória que me fez escrever `visual` no Desmoralizar).
- **Os traços agora são os do sistema, não os da minha memória.** Eu havia
  escrito `visual` no Desmoralizar e `manipulate` nas manobras físicas. O
  compêndio diz outra coisa, e traço a mais é falso positivo de imunidade à
  espera de acontecer. Lidos do `pf2e.actionspf2e` na mesa e copiados.

### Adicionado
- **Seção Companheiros no painel.** Pedido do Will: uma div irmã de Ações e Em
  vigor agora, em ordem alfabética entre as duas. Companheiro e montaria
  deixam de ser uma faixa solta pendurada no topo da coluna e passam a ser uma
  seção com nome — que aparece mesmo vazia, porque esconder a funcionalidade de
  quem ainda não tem bicho é como ela nunca é descoberta.
- **Em vigor agora mostra TUDO que está pegando no personagem.** Efeitos e
  condições, em selos com ícone e número, como o HUD da token — Assustado 2 e
  Escudo Erguido lado a lado, que é como a mesa pensa. Os do módulo vêm com a
  borda laranja, as condições com borda tracejada. As recargas do módulo
  continuam em texto logo acima, porque nelas se clica; os selos são leitura.

## [1.4.2] — 2026-09-28
Dois ajustes de mesa na montaria, pedidos depois do primeiro teste de jogo com
o par montado.

### Corrigido
- **A token da montaria some de verdade.** `hidden: true` tira a token dos
  jogadores, mas o mestre continuava vendo um fantasma translúcido por cima da
  token montada. Montar agora também zera a opacidade (`alpha: 0`) e guarda a
  opacidade anterior no registro do par; desmontar devolve o valor guardado, e
  não um `1` chutado — quem pinta uma token a 0.6 quer ela a 0.6.

### Adicionado
- **"Os dois" no pop-up de dano.** O dano deixou de assumir que todo acerto
  escolhe um só: uma bola de fogo pega cavalo e cavaleiro. Escolhendo os dois,
  **cada um recebe a rolagem inteira e resolve o IWR dele** — que é a razão de
  a interceptação acontecer antes do cálculo de resistências, e não depois. Com
  um só escolhido nada mudou.
- **`api.targets.resolveInParty`.** O caminho da exploração só era alcançável
  pelo painel, e o painel só entra nele quando o personagem não tem token na
  cena — uma condição que nenhuma bateria consegue montar. Exposto na API, ele
  passou a ser testável, e foi testado: sete membros, distância 0, elegíveis.

### Corrigido (do primeiro teste rodado num cliente de JOGADOR)
- **Guardar `alpha: 0` seria uma armadilha.** A token da montaria na mesa do
  Will já estava com opacidade 0 antes desta versão existir — contorno manual
  da queixa. Guardar esse 0 como "opacidade anterior" faria o desmontar
  devolver a token **invisível para sempre**, sem aviso. Um 0 ali só pode
  significar "já estava escondida", então ele vira 1.
- **A CD não é mais calculada para quem não pode vê-la.** Ela era computada
  para todo mundo e escondida só no desenho — ou seja, o número ia no contexto
  do cliente, a um F12 de distância. Um segredo que viaja não é segredo. Agora
  só o Mestre calcula; o jogador recebe vazio e o desenho escreve "CD ?".

## [1.4.1] — 2026-09-28
Uma linha errada na 1.4.0 derrubou metade do módulo em silêncio. Esta versão
conserta a linha e, mais importante, faz o módulo parar de ser capaz disso.

### Corrigido
- **O caminho do libWrapper precisa ser GLOBAL — e isso custou uma sessão.**
  Eu registrava o desvio de dano montado passando
  `` `${classe.name}.prototype.applyDamage` ``. Errado por dois motivos: o
  libWrapper resolve o caminho a partir do escopo **global**, e `ActorPF2e` não
  é global; e o pacote do Pathfinder é **minificado**, então `classe.name` nem
  era "ActorPF2e", era uma letra. O registro levantou erro, o erro subiu pelo
  `activate()` inteiro, e **tudo que vinha depois dele não aconteceu** —
  inclusive o `registrarBloqueios`, que é quem faz a imunidade impedir alguma
  coisa. **A mesa jogou uma sessão inteira com as imunidades calculadas e
  nenhuma delas bloqueando nada**, e o único sinal foi um `Error thrown in
  hooked function '' for hook 'setup'` perdido no meio de duzentas linhas.
- **O arranque agora isola cada peça.** Este é o conserto que importa: um módulo
  com oito subsistemas independentes não pode deixar um deles derrubar os outros
  sete. Cada peça é armada no seu próprio `try`; uma que caia avisa alto — no
  console e numa notificação — e as demais seguem.
- **Montar pelo catálogo MONTA.** Resolver a ação Montar com um alvo escolhido
  mandava só o card do sistema, e a token do bicho continuava lá. O card sozinho
  não é resposta a quem clicou em Montar com um alvo na mira.
- **Sintaxe de apagamento de flag.** O `"-=chave": null` legado cospe aviso de
  depreciação a cada escrita no Foundry 14 e some na 15 — o console estava cheio
  deles. Trocado pelo operador novo, com recuo para o legado onde ele não
  existir.
- **A lista de vínculos trazia o bestiário inteiro** — warsworn, sombras,
  zumbis, e uma chuva de retratos 404. Ninguém vincula um zumbi de outra
  campanha como familiar. Agora são as fichas que a pessoa controla, mais os
  companheiros e familiares que ela ao menos enxerga.
- **O último ícone 404** saiu do JSON; o `imgFrom` já cobria aquela entrada.

### Novo teste
`node testes/sanidade.test.mjs` — conferências **estáticas sobre o próprio
fonte**, e ele nasceu desta sessão. Nenhum teste de comportamento pegaria o
defeito acima: o código estava sintaticamente perfeito e todos os testes
passavam. O que pega é ler o TEXTO procurando padrões que só dão errado em
runtime — caminho de libWrapper que não é global, sintaxe de apagamento
depreciada, handler de socket chamado e nunca registrado, e o arranque sem
isolamento.

## [1.4.0] — 2026-09-28
Montaria: duas fichas, uma token. E o Will já tinha visto o desenho certo —
*"só precisamos comunicar essas duas ferramentas"*.

### A divisão de trabalho
O **Shapeshift** cuida da aparência (arte e tamanho, disparados por um slug). O
**Assistant** cuida do estado (esconde a token, mantém as posições juntas,
decide quem leva o quê). **Eles não se chamam** — conversam por um slug
configurável, que é o acoplamento mais fino possível entre dois módulos.

### Adicionado
- **Vínculos com papel**: familiar, companheiro animal, montaria, lacaio. Pedido
  separado do Will, e virou a base de tudo: é o vínculo de montaria que faz o
  botão Montar aparecer. Nem o Foundry nem o Pathfinder guardam essa relação —
  o campo `master` existe só no ator do tipo `familiar`, e companheiro animal
  não é um. Quem já tinha um companheiro marcado na 1.3.1 não perde nada.
- **Montar e desmontar.** A token do bicho é **escondida, nunca apagada**:
  apagar perderia efeitos, posição e configuração, e desmontar teria de recriá-la
  do protótipo. Ela **anda junto** com a token montada — sem isso, desmontar
  devolveria o cavalo ao ponto de partida e o grupo cruzaria o mapa com um
  cavalo invisível parado lá atrás.
- **O pop-up de "quem leva isso?"**, um só para os três casos: dano,
  salvaguarda e efeito.

### A decisão técnica que mais importa
**O dano é interceptado ANTES do cálculo de resistências.** Se a interceptação
esperasse a escrita dos pontos de vida, o número que chega **já teria passado
pelo IWR de quem estava na token** — mandá-lo para o outro aplicaria as
resistências do cavalo no cavaleiro, e um cavalo resistente a fogo protegeria o
cavaleiro sem ninguém perceber. Interceptando em `applyDamage`, quem você
escolhe recebe a rolagem inteira e o sistema calcula o IWR **dele**.

As **salvaguardas**, ao contrário, são interceptadas **depois**, e isso também é
consciente: a rolagem nasce de meia dúzia de caminhos diferentes e não há um
ponto único para embrulhar sem entrar fundo no sistema. Perguntar depois é menos
elegante e muito mais confiável.

### De brinde
- **−2 de circunstância em Reflexos** enquanto montado — regra impressa que
  ninguém aplicava, agora dentro do próprio efeito.
- **Desmonta sozinho quando a montaria cai.** A regra não diz isso com essas
  palavras, mas deixar o par montado num cadáver é pior que a aproximação.

### O que NÃO entrou, e por quê
Mexer na barra de iniciativa (montar no meio de um encontro tem regra própria, e
iniciativa alheia é coisa que o Mestre quer na mão), bloquear o arrasto da token
do cavaleiro (brigar com o Mestre no momento errado) e sobrescrever o
deslocamento. Os três estão registrados em `research/10_montaria.md`.

### Novo teste
`node testes/vinculos.test.mjs` — 26 asserções, com ênfase em **um ator, um
papel** (remarcar troca, nunca duplica), na migração da flag da 1.3.1, e em
ficha apagada virar vínculo órfão VISÍVEL em vez de sumir calada.

## [1.3.1] — 2026-09-25
O Apoiar, do jeito que o Will desenhou — e uma correção no próprio teste do
jogador, antes que ele saísse daqui.

### Corrigido
- **O teste do jogador procurava a ficha no lugar errado.** Eu olhava só
  `ui.windows`, que no Foundry 13+ guarda apenas as janelas do sistema antigo;
  as fichas do Pathfinder migraram para `foundry.applications.instances`. O
  teste diria *"não achei a ficha"* com a ficha aberta na tela, e o jogador
  reportaria um defeito que não existe. Agora procura nos dois, e a cópia do
  relatório tem três caminhos em vez de um.

### Adicionado
- **Apoiar, pelo companheiro marcado.** Desenho do Will: *"o apoiar é
  basicamente 'ativar' a habilidade de apoiar da criatura que o personagem
  marcou como montado a partir do nosso assistente"*. É a leitura certa, e ela
  evita a armadilha em que eu quase caí: **não é preciso catalogar os 99
  benefícios**, um por tipo de bicho. O benefício já está na ficha do
  companheiro; o que faltava era o encanamento.
  - Uma faixa no topo da coluna de ações marca o companheiro e aciona o Apoiar
    dele. Só aparece para quem tem companheiro à vista.
  - O card vai ao chat exatamente como se alguém clicasse na ficha do bicho, **e
    o efeito entra em quem mandou** — que é o passo que ninguém automatiza.
  - A etiqueta diz se o bicho tem a habilidade **`mount`**, porque é a regra que
    o pedido tocava: sem ela, um companheiro carregando cavaleiro **não pode
    mover e Apoiar no mesmo turno**. O painel avisa; não bloqueia, porque quem
    decide se está montado é a mesa.

### O que a investigação do `pf2e-animal-companions` mudou
- **É um módulo só de compêndio.** O código inteiro dele tem 1.580 bytes e
  serve para um aviso de migração de Eidolon. **Sem API, sem hooks, sem socket,
  e sem vínculo companheiro↔dono em lugar nenhum.** A marcação do assistente é a
  única ligação que vai existir.
- **Acionar o Apoiar não aplica o benefício**, nem lá nem no sistema: 69 dos 99
  itens têm `rules: []`, e o benefício vive num efeito separado, ligado só por
  um link na descrição que um humano clica. É o inverso do Tomar Cobertura —
  lá o sistema já aplicava e eu não podia repetir; aqui ninguém aplica.
- **A integração é acoplada à forma dos dados**, e três irregularidades reais
  entraram no teste: oito benefícios com `slug: null`, um com "benefit" em
  minúscula, e a habilidade `mount` que é **prosa em HTML**, em dois formatos.
- O Apoiar **saiu do catálogo**: não é ação do personagem, e mantê-lo lá
  prometeria uma ação que ele não tem.

### Novo teste
`node testes/companheiros.test.mjs` — 25 asserções, e os dublês reproduzem as
irregularidades dos dados reais em vez de um caso ideal.

## [1.3.0] — 2026-09-25
Tática e companheiros, mais a bateria que faltava: a do JOGADOR.

### Adicionado
- **Bateria do jogador** (`research/TESTE_JOGADOR.js` + o roteiro em `.md`).
  Tudo neste módulo foi testado pelo Mestre até aqui, e o Mestre é o usuário
  fácil: enxerga todos os tokens, escreve em qualquer ficha, vê todas as CDs e
  tem o painel do menu à esquerda. O jogador não tem nada disso. A bateria
  procura os três limites que só o cliente dele revela: **permissão** (aplicar
  imunidade num aliado que não é seu passa pelo socketlib e pelo Mestre eleito —
  sem os dois, falha quieto), **vazamento** (nenhum token invisível pode
  aparecer na lista, nenhuma CD pode aparecer para o jogador) e **acesso** (os
  botões existem para ele, e o painel do Mestre não). Ela termina copiando um
  relatório para a área de transferência.
- **Aparar.** Trait de arma, +1 de circunstância na CA até o início do seu
  próximo turno. **Não existe ação de Aparar** no compêndio nem em
  `game.pf2e.actions`: o sistema o expõe como botão auxiliar da arma, e esse
  botão já aplica o efeito e já trava contra aparar duas vezes. Então o módulo
  **aperta o botão do sistema** em vez de aplicar o efeito por fora. O que ele
  acrescenta é a proficiência treinada, que o texto do trait exige e o sistema
  não confere.
- **Tomar Cobertura, com detecção** — o "apenas se" do pedido do Will. O sistema
  aplica o `Effect: Cover` sozinho e modela bem os quatro graus, inclusive o
  "maior só contra ataques à distância" de quem está caído. Mas **não detecta
  cobertura** (não há `checkForCover`, nem lógica de parede, nem API) e **nunca
  expira o efeito** (a duração dele é `unlimited`, enquanto a regra manda acabar
  ao sair do quadrado, atacar ou cair inconsciente). O módulo detecta, aplica
  com o grau já escolhido — sem pop-up, porque perguntar seria pedir ao jogador
  que repetisse o que o módulo descobriu — e expira nas três situações.
- **Comandar um Animal** e **Montar**, as duas registradas no sistema. Comandar
  não tem alcance impresso, e por isso entra como `unlimited` em vez de eu
  inventar 30 pés.
- **Apoiar, parcial e declarado como tal.** Quem age é o companheiro e o
  benefício cai no handler — mas o benefício é **diferente por tipo de
  companheiro**, e o PF2e 8.5 **não traz nenhum**: não existe tipo de ator de
  companheiro, nem pacote, nem item Support. Quem traz isso é o módulo de
  terceiros da mesa. A entrada aciona o item Support que estiver na ficha do
  bicho e para aí.

### Decisões que vale registrar
- **A detecção de cobertura avisa, não recusa.** A regra fala em "um obstáculo
  que poderia bloquear armas"; o que o Foundry sabe é onde estão as paredes. Um
  mapa tem caixotes e carroças que não são paredes. Recusar com base numa
  varredura de paredes seria o módulo achando que sabe mais que o Mestre sobre o
  mapa dele.
- **Aparar e Tomar Cobertura não declaram `effectUuid`**, e o teste agora
  impede que declarem. Seria empilhar um segundo efeito e dobrar o bônus. É a
  lição do Tratar Ferimentos ao contrário: lá eu não achei o caminho do sistema
  e o declarei inexistente; aqui a tentação é ignorá-lo.
- **A regra de montaria que o pedido queria** não é uma ação nova: um companheiro
  carregando cavaleiro usa só o Deslocamento terrestre e **não pode mover e
  Apoiar no mesmo turno**, a menos que tenha a habilidade especial `mount`, que
  remove as duas restrições.

## [1.2.2] — 2026-09-25
A rodada do primeiro TESTE DE JOGO de verdade — sessão inteira, com o grupo. O
log dela entregou duas coisas que nenhum teste de bancada tinha pegado, e uma
delas eu tinha causado duas versões antes.

### Corrigido
- **O TRATAR FERIMENTOS PAROU DE RESOLVER, e a culpa é da 1.2.0.** Na 1.2.0 eu
  embrulhei a via de ação do sistema no `comCard`, achando que contar o card no
  chat seria o sinal honesto de que a ação aconteceu. Foi o contrário: o
  `treatWounds()` do sistema **abre um diálogo** e volta na hora, sem card
  nenhum. O `comCard` via silêncio e respondia *"nenhuma via resolveu"* — e a
  ação mais usada do módulo ficou inútil na mesa. O log tem três tentativas
  seguidas, cada uma com o diálogo aberto logo antes. **O diálogo ERA a prova, e
  eu a ignorei.** Quem confirma estas ações é o ouvinte do resultado, que já
  existia: a imunidade só nasce quando uma rolagem chega ao chat.
- **A cura entrava sem a imunidade.** Queixa do Will, e é consequência direta da
  anterior. Quando nenhuma via resolvia, a resolução desistia — mas o ouvinte do
  resultado e o bilhete da cura **ficavam vivos por um minuto**. A rolagem que o
  jogador fazia à mão depois acordava esses órfãos: a cura entrava, e a imunidade
  não, porque quem a aplica é o painel, que já tinha ido embora. O log mostra
  três ouvintes órfãos disparando na mesma rolagem. Agora desistir desarma tudo
  que foi armado.
- **"Bloqueado" virou o motivo de verdade.** *"Trip fora de alcance não informa
  fora de alcance"*. A lista de alvos já trazia o motivo em cada linha, mas o
  aviso da recusa era genérico — e é o aviso que a pessoa lê no meio do combate.
  Agora cada nome vem com a sua razão e com o alcance da ação, que numa manobra
  muda conforme a arma na mão. E quando **nenhum** alvo serve, o painel diz por
  quê em vez de pedir "escolha pelo menos um alvo".
- **Os seis ícones 404 saíram do JSON.** Eu escrevia caminhos de ícone do núcleo
  de cabeça e não tenho como conferir a árvore de ícones da instalação do Will
  daqui. O ícone agora vem do compêndio, ou do item que a personagem usou, ou do
  reserva — todos garantidos.

### Adicionado
- **MODO EXPLORAÇÃO: o grupo age pelo token do grupo.** Pedido do Will depois da
  sessão: *"quando estou usando modo de exploração, o grupo não consegue usar o
  assistant... permitir que os personagens possam ativar o assistant (e
  considerar os membros da Party todos adjacentes) quando a token da party
  estiver na cena."*

  Em exploração o Pathfinder recolhe os tokens individuais e põe um do grupo no
  mapa regional. Toda a triagem de alvos do módulo é geométrica, e sem tokens
  não há o que medir: o painel morria em *"este personagem não tem token na
  cena"*, justo quando o Tratar Ferimentos é mais usado. Agora, se o grupo está
  na cena, o personagem age a partir dele e os companheiros contam como
  adjacentes — que é a leitura fiel do que o token do grupo representa.

  **Dispensar a geometria não dispensa a regra**, e isso tem teste: imunidade,
  disposição e natureza do alvo continuam valendo inteiras em exploração. Um
  aliado imune ao Tratar Ferimentos continua imune; um morto-vivo continua
  sendo ferido por Curar. Só a distância deixa de existir. E manobra ofensiva
  não lista companheiro de grupo — lista vazia é a resposta certa.

### Novo teste
`node testes/exploracao.test.mjs` — 20 asserções, com ênfase em provar que o
atalho da distância não virou atalho de regra.

### Nota de instalação
O log da sessão dizia `Trovador Assistant 1.0.0 pronto` enquanto carregava 24
ações e 12 cooldowns — que são os números da 1.2.1. O Foundry lê o `module.json`
no START DO SERVIÇO: descompactar por cima com o serviço rodando deixa o código
novo e o número velho. Um `systemctl restart foundryvtt` acerta o número.

## [1.2.1] — 2026-09-24
A rodada de fechar lacunas. O Will: *"Você consegue preencher essas lacunas
detectadas?"* — as que eu mesmo tinha marcado como "não verificado" nas duas
versões anteriores. Fechando-as, apareceu um defeito que estava no módulo desde
a 1.0.0 e que ninguém tinha como ver.

### Corrigido
- **O RANK DA CONJURAÇÃO. Este é o importante.** Os efeitos do Pathfinder que
  escalam não leem o nível de quem lançou: leem o nível **do próprio documento
  de efeito**. O `Spell Effect: Shield` calcula a dureza como
  `5*ceil(@item.level/2)`; o `Rousing Splash` dá `(@item.level)d4` de PV
  temporários; o `Heroism` dá +1, +2 ou +3 por faixa. O módulo criava o efeito a
  partir do compêndio e **não tocava em `system.level.value`**, que vem 1 de
  fábrica. Ou seja: o Escudo de uma personagem de nível 10 (rank 5, dureza 15)
  entrava com **dureza 5**, e o Rousing Splash dava **1d4** em vez de 5d4. Sem
  erro, sem aviso — só o número errado na ficha, no meio do combate. Agora o
  rank efetivo da magia é carimbado no efeito. Só para MAGIA: o nível de um feat
  é o nível em que ele é aprendido, e carimbá-lo daria outro número errado.

### Adicionado
- **Heroísmo, Soothe e Impor as Mãos aplicam o efeito.** Os três tinham o
  efeito no compêndio e o UUID nunca fora buscado, então a resolução mandava o
  card e mais nada. Nota: o de Impor as Mãos dura **1 rodada**, não 1 minuto, e
  já inverte sozinho para morto-vivo (−2 na CA em vez de +2) por uma regra do
  próprio efeito — o módulo não ramifica, aplica e deixa o sistema decidir.
- **Escapar.** Fecha o laço do Agarrar, que na 1.2.0 aplicava a condição sem ter
  como desfazê-la a pedido do agarrado. O alvo da ação é **quem agarrou**,
  porque é a CD dele que vale — e o sistema não tem como saber quem é, então
  quem responde é a marca que o módulo grava. Solta só os agarres daquele
  agarrador: a regra diz *"conditions imposed by your chosen target"*, de uma
  fonte, não de todas. Quem está preso por dois inimigos escapa de um por vez.
- **Botão "Soltar".** Para largar de propósito quem você agarrou. Aparece só
  quando há alguém para soltar, e com o nome de quem. Não existe regra impressa
  para isso — o Release do sistema cobre objetos na mão, não criaturas — então
  é alavanca de mesa declarada como tal, não automação de regra.
- **Alcance de manobra ciente da arma.** Nenhuma das manobras de Atletismo
  imprime cláusula de alcance, e eu tinha marcado isso como "não verificado" nas
  duas versões anteriores. A regra existe — só não está nas ações, está nos
  **traits das armas**: *"This uses the weapon's reach (if different from your
  own)"*, a mesma frase em `trip`, `shove`, `disarm` e `grapple`. O "if
  different from your own" é o que prova que, sem arma, a manobra usa o seu
  alcance. Então: com uma alabarda você derruba a 10 pés, e o `ranged-trip`
  derruba até o primeiro incremento de alcance da arma. Tratar as quatro como 5
  pés fixos tornava impossível uma jogada comum.

### Novos testes
- `node testes/efeitos.test.mjs` — o rank da conjuração, e as invariantes de
  `effectUuid` do catálogo inteiro. Ele existe por causa do defeito acima: é a
  classe de erro que teste de mesa não pega, porque não quebra nada.
- `testes/manobras.test.mjs` cresceu para cobrir o Escape e o alcance de
  manobra.

### O que continua em aberto, e por quê
- **Não existe regra geral impressa** dizendo que uma ação com o trait `attack`
  e sem alcance declarado usa o alcance corpo a corpo. A conclusão acima vem das
  quatro frases de trait de arma, que são consistentes e explícitas, mas
  indiretas. Registrado como tal.
- **O que conta como "você se move"** para encerrar um agarre não é qualificado
  no texto. O módulo trata qualquer mudança de posição do agarrador como
  movimento, e não faz nada quando quem se move é o agarrado — a regra não diz
  que o agarre cai nesse caso.
- **O texto exato do Bon Mot no AON** continua não reproduzível (recusa por
  direito autoral). A conferência campo a campo — nível, fonte, traits,
  pré-requisitos, custo, alcance, ausência de imunidade, quais graus existem —
  bate com a reprodução licenciada do sistema.

## [1.2.0] — 2026-09-24
As sete ações ofensivas. O Will: *"Seria interessante incorporar, nesse estágio,
as ações ofensivas certo? Bon Mott, Desmoralizar, Shove, Pull, Disarm... Por que
eles também possuem um range, também requerem uma rolagem, alguns tem
imunidades, e seria interessante já aplicar os efeitos, e com o alvo designado
eles já tem uma rolagem definida de CD (a CD não deve ser exibida para os
jogadores por Default)."* Depois, o Agarrar; e o "Pull" era o **Reposicionar**,
que é a manobra do Remaster para arrastar a criatura — Pull não existe em
Pathfinder 2e.

Entraram: **Bon Mot, Desmoralizar, Agarrar, Empurrar, Reposicionar, Derrubar e
Desarmar.** Regras conferidas no Archives of Nethys e no código do sistema
8.5.1, com o registro em `research/08_acoes_ofensivas.md`.

### Adicionado
- **O eixo inimigo.** Até aqui o módulo inteiro só enxergava aliados, porque
  todo o catálogo era de apoio. `targeting.enemyOnly` vira o eixo. O NEUTRO
  entra de propósito: dá para empurrar um transeunte, e é justamente o caso em
  que o Mestre mais precisa da lista.
- **O grau de sucesso decide o que acontece — e em quem.** Novo bloco
  `outcomes` no catálogo, por grau, com destino explícito. Isto não é detalhe:
  **três das sete punem QUEM AGIU na falha crítica.** Errar feio um Empurrão
  derruba você, não o inimigo. Um motor que mandasse "resultado → aplica no
  alvo" acertaria quatro e erraria três, sem nunca dar erro no console.
- **A CD por alvo, oculta para o jogador.** Calculada para todos — quem age
  precisa saber que o alvo é válido — e visível só para o Mestre. O jogador lê
  `CD ?`, que diz a verdade: existe uma CD, e ela não é assunto dele. Lida uma
  vez por alvo, porque `dc.value` é getter computado e refaz a soma a cada
  leitura.
- **Imunidade do Desmoralizar, 10 minutos, POR ORIGEM.** O texto diz *"immune
  to **your** attempts to Demoralize it"*, e o possessivo é a exceção prevista
  pela regra de Temporary Immunity — outro personagem ainda pode desmoralizar o
  mesmo alvo. Mesma forma da Medicina de Batalha, então ela é agrupada: vários
  intimidadores viram um ícone só. E nasce em **qualquer** resultado, inclusive
  na falha. O sistema PF2e não rastreia nada disso — conferido no código, é
  lacuna real e não duplicação.
- **Manutenção do agarre.** O Agarrar é a única das sete que não é "aplica e
  esquece": dura até o fim do seu próximo turno e cai se você se mover, e o
  Pathfinder 2e do Foundry **não implementa nenhuma das duas coisas** (nem
  rastreia quem agarrou quem — não há campo para isso na condição). Aplicar
  `agarrado` e ir embora deixaria a mesa com criaturas presas para sempre, que
  é pior que não automatizar. Então o módulo marca quem agarrou, solta ao fim
  do turno seguinte, solta quando o agarrador anda, e solta quando um novo
  Agarrar do mesmo agarrador falha — porque a falha do Agarrar é a única falha
  destrutiva das sete.

### O que o módulo NÃO automatiza, de propósito
- **Movimento forçado** (Empurrar, Reposicionar). A regra do Reposicionar exige
  que o alvo fique dentro do seu alcance *durante todo o caminho* e não
  atravesse obstáculos. Arrastar o token em linha reta ignoraria as duas coisas.
- **Resultado permissivo.** A falha crítica do Reposicionar diz que o alvo
  *pode* mover você; a do Agarrar dá ao alvo a *escolha* entre agarrar ou
  derrubar. "Pode" e "ou" são decisões de jogador.
- **Dano** (o 1d6 do Derrubar crítico) e **qual item cai** no Desarmar crítico.

  Nesses casos chega uma nota no chat com o que a regra manda. Um aviso que diz
  a coisa certa vale mais que uma automação que faz a coisa errada.

### Armadilhas que o código evita, e que valem registro
- **Condição em dobro.** Derrubado, Agarrado e Preso já concedem Desprevenido
  sozinhos (e os dois últimos, Imobilizado), em memória, pelo próprio sistema.
  Aplicar Desprevenido junto contaria o −2 de CA duas vezes, e ninguém percebe
  olhando a ficha. Preso também já suprime Agarrado por `overrides`, então o
  crítico do Agarrar aplica **só** Preso.
- **Um alvo, não uma lista.** A opção do sistema chama-se `target`, no
  singular; sem ela ele lê os alvos marcados e **descarta todos menos o
  primeiro**, em silêncio. E passar o ator cru em vez do token zera o cálculo
  de distância.
- **O Bon Mot não está registrado** em `game.pf2e.actions` no 8.5 — só existe a
  função legada, que devolve `undefined` tenha funcionado ou não. A via dele
  conta o card no chat em vez de acreditar no retorno.
- **Uma CD com slug errado não dá erro** no PF2e: cai no padrão da ação, em
  silêncio. `testes/manobras.test.mjs` valida os sete.

### Novo teste
`node testes/manobras.test.mjs` — 90 asserções sobre o catálogo ofensivo. Ele
existe porque as três correções de regra que este projeto já sofreu foram todas
**erros de dado**, não de código: o módulo rodava liso e aplicava a regra
errada. Ele confere contra qual defesa cada manobra rola, em quem cai cada
falha crítica, que nenhuma aplica condição em dobro, e que toda chave de texto
existe nos dois idiomas.

## [1.1.0] — 2026-09-24
A rodada da cura. O Will tinha dito, na 0.9.0, que a cura não ser aplicada
sozinha *"está ok se a ideia era essa pra ter algum controle"*; na 1.0.0 ele
mudou de ideia e cobrou as duas — Tratar Ferimentos e Heal/Harm. Ele tinha
razão: uma imunidade que nasce sem os pontos de vida entrarem é o pior dos dois
mundos, e era exatamente o que estava acontecendo.

### Adicionado
- **A cura entra sozinha.** Quando o card de cura da ação resolvida chega ao
  chat, o módulo lê o total que o *sistema* rolou e manda o *sistema* aplicá-lo
  nos alvos escolhidos — o mesmo caminho do botão de coração
  (`actor.applyDamage` com número negativo), sem recalcular nada.
  Há uma setting para desligar, `Aplicar a cura automaticamente`.
  - **Heal e Harm respeitam o void healing alvo a alvo.** Quem é curado pela
    energia recebe PV; quem é ferido por ela leva o dano **com IWR** — passar
    só o número pularia resistência e imunidade em silêncio, então o dano viaja
    como rolagem inteira. Quem decide é `actor.isAffectedBy`, nunca uma lista
    de traits nossa: um dhampir é vivo e mesmo assim é curado por void.
  - **Quem for ferido em vez de curado aparece num aviso separado.** Com o Heal
    de 3 ações numa emanação, o mesmo card cura uns e fere outros; ninguém deve
    descobrir isso pela barra de vida.
- **O painel do Mestre virou uma navegação.** Clicar num token não abre mais
  uma janela nova: a lista cede o lugar ao assistente, no mesmo ponto da tela,
  com um botão **Voltar** no topo. Uma janela de cada vez — antes, dez tokens
  viravam onze janelas.
- **Três blocos na lista do Mestre**, cada um na sua `div`: quem está na
  iniciativa (em ordem de iniciativa, com o turno atual destacado), quem está
  disponível, e quem caiu (apagado, no fim, mas presente — o Mestre precisa dos
  caídos para o Tratar Ferimentos). Cada linha mostra iniciativa e PV.

### Corrigido
- **O botão do Mestre no menu de controles, enfim.** Três versões seguidas ele
  não apareceu. A causa: `getSceneControlButtons` dispara na montagem da
  interface, **antes** do `ready`, e eu registrava o gancho no `ready` — o
  console do Will não tinha nem a linha de sucesso nem o aviso de erro, e foi
  essa ausência que entregou o diagnóstico. Agora o gancho é registrado no
  `init` e os controles são redesenhados no `ready`.
- **Regressão da 1.0.0: recarga sem efeito de compêndio era escrita e nunca
  mais encontrada.** A 1.0.0 passou a criar um efeito de verdade para elas, mas
  a busca continuou exigindo `effectUuid` — então Glass Shield e Rousing Splash
  bloqueavam coisa nenhuma. As duas pontas agora usam o mesmo slug, vindo da
  mesma função. (Era o que o `TA.escrita()` do Will acusou em três linhas.)
- **Ícones inexistentes.** Eu tinha escrito caminhos de ícone de cabeça e
  vários não existem — o log do Will trazia `Invalid Asset` e 404. Agora o
  ícone vem, em ordem: de um documento do compêndio (`imgFrom`), do **item que
  a personagem realmente usou**, do caminho declarado **se** a auditoria do
  `ready` confirmar que ele existe, e por fim de um ícone do núcleo do Foundry.
  O que não existir entra numa lista negra e nunca mais é escrito num efeito.

### Mudado
- **Identidade visual unificada com o Trovador Shapeshift.** Pedido do Will,
  com a captura dos dois botões lado a lado. O botão da ficha agora tem o nome
  *Assistant* escrito ao lado do ícone, na mesma forma, no mesmo laranja e com
  as mesmas medidas do botão do outro módulo, e as janelas do Assistant usam o
  mesmo degradê roxo/vinho no cabeçalho. Os valores de cor foram copiados de
  `trovador-shapeshift.css`, um a um: antes eram dois roxos parecidos e dois
  laranjas parecidos, que é o jeito mais rápido de parecer defeito.

## [1.0.0] — 2026-09-24
A rodada em que o pedido 3 original do Will — *"aplicar o efeito no alvo"* —
finalmente foi cumprido. Ele estava aberto desde o primeiro dia.

### Corrigido
- **O efeito da ação agora é aplicado em quem foi escolhido.** O Pathfinder
  manda o card ao chat e espera alguém arrastar o efeito; o módulo passou a
  aplicá-lo. Era a causa de dois relatos de uma vez: o Escudo que resolvia sem
  pôr o efeito na ficha, e o Rousing Splash que deixava o alvo imune sem lhe
  dar os PV temporários. Nunca aplica em duplicata, e quando o efeito **não**
  entra a imunidade também não nasce — imunidade sem benefício é o pior dos
  dois mundos.
- **Toda imunidade tem ícone.** As que o sistema não publica como efeito viviam
  em flags, invisíveis no painel de efeitos — foi o caso do Glass Shield. Agora
  o módulo constrói o efeito, com nome e ícone próprios, e elas passam a ser
  agrupáveis e removíveis pelo pop-up como qualquer outra.
- **O texto da imunidade agora diz a regra certa.** "Imune ao Tratar Ferimentos
  de Sylveth" sugeria que outro curandeiro poderia tratar — e não pode, porque
  essa imunidade é global. O possessivo ficou só para o escopo por curandeiro;
  na imunidade global, quem causou vai entre parênteses.
- **Parou de anunciar sucesso quando a conjuração falhou.** O Foundry dizia
  "Cannot cast Harm: slot is already expended" e o módulo respondia "Harm
  resolved". O `cast()` do sistema recusa em silêncio; agora o sinal é o card
  de chat — sem card, não aconteceu.

### Mudado
- **Botão da ficha ao lado do Shapeshift, com a mesma forma.** Os dois módulos
  são do mesmo autor e agora leem como um só: um link discreto depois do
  título, sem moldura. Ele se posiciona depois do botão do Shapeshift quando
  este existe, para a ordem não depender de quem desenhou primeiro.
- **As fichas são descobertas pelo Foundry** (`CONFIG.Actor.sheetClasses`) em
  vez de uma lista escrita à mão, como o Shapeshift já fazia.
- **O painel do Mestre passou a se explicar.** Se o grupo de controles não for
  encontrado, o log diz quais existem e lembra que `TrovadorAssistant.openGM()`
  abre o painel de qualquer jeito.

## [0.9.0] — 2026-09-24
Pesquisa do Kineticist e incorporação de Heal e Harm, a pedido do Will.

### Adicionado
- **Heal e Harm, com as três formas.** Uma entrada só, com `variants`: 1 ação é
  toque, 2 ações são 30 pés, 3 ações são uma emanação de 30 pés que pega todo
  mundo. Duplicar em três entradas deixaria as três livres para divergir.
- **O painel avisa quando a ação FERIRIA o alvo.** Uma criatura com void healing
  é curada por Harm e ferida por Heal — e quem decide isso é o sistema
  (`actor.isAffectedBy`), não uma lista de traits nossa. Isso importa: um
  **dhampir** é vivo, não tem a trait undead, e mesmo assim é curado por void.
  Olhar o trait erraria exatamente no caso que aparece em mesa.
- **Seis impulses do Kineticist**, escolhidas por exercitarem coisas diferentes:
  Bálsamo do Oceano, Colheita Fresca, Pitada de Ervas, Torrente no Sangue, Pele
  de Espinhos e Renascer em Pedra Viva — as seis com imunidade ou recarga de
  verdade, todas globais pela regra de Temporary Immunity.
- **Área sem teto** (`maxTargets.all`), para a emanação de 30 pés.
- **`research/07_kineticist_heal_harm.md`** — o levantamento inteiro, incluindo
  o que ficou de fora e por quê.

### Não adicionado, de propósito
- **Nenhuma impulse do Kineticist recarrega como o cantrip Escudo.** Hardwood
  Armor e Metal Carapace deixam usar Shield Block sem ter o feat, mas não têm
  recarga nenhuma. Nada a acrescentar ao motor de reação.
- **Heal e Harm não geram imunidade** — confirmado nas duas fontes. O motor não
  inventa uma.
- Dezenas de impulses dizem "if you use this impulse again, any previous one
  ends". Isso é substituição de instância, não cooldown; tratar como cooldown
  bloquearia um uso que a regra permite.

## [0.8.0] — 2026-09-24
Decisão do Will sobre quando a imunidade nasce, mais uma conferência das regras
no Archives of Nethys que corrigiu dois erros meus.

### Mudado
- **A imunidade nasce quando o resultado chega ao chat**, não quando o diálogo
  abre. Cancelar a rolagem do Tratar Ferimentos deixa de bloquear o paciente. O
  carimbo de início continua sendo o do começo da atividade, para a janela de 1
  hora seguir cobrindo os 10 minutos de tratamento. Se nada chegar ao chat em 3
  minutos, o painel diz que **não** aplicou imunidade nenhuma — silêncio nunca
  vira "aconteceu".

### Corrigido
- **`healers-tools` não existe.** O Remaster renomeou para `healers-toolkit`, e
  o arquivo antigo saiu do sistema — o requisito do Tratar Ferimentos estava
  quebrado desde a 0.7.0. Agora a lista tem os quatro itens que de fato
  satisfazem: kit, kit expandido, Marvelous Medicines e a versão greater.
- **Continual Recovery não torna a imunidade específica de quem tratou.** O
  texto só encurta de 1 hora para 10 minutos. Eu tinha implementado errado, e o
  teste afirmava o meu erro — os dois foram corrigidos.
- **Heroísmo não exige alvo disposto**: o campo Targets diz "1 creature".

### Adicionado
- **Glass Shield** e **Rousing Splash**, as duas que o Will pediu para testar.
- **O motor de Shield Block ficou genérico.** Escudo e Glass Shield têm a mesma
  cláusula de recarga palavra por palavra, mas são magias diferentes: bloquear
  com uma não pode recarregar a outra. Quem reage passou a ser declarado no
  catálogo, então a terceira magia com essa cláusula é dado, não código.
- **A imunidade do Rousing Splash recusa o EFEITO, não o lançamento**, porque o
  texto diz "immune to the temporary Hit Points from rousing splash" — a
  imunidade é aos PV temporários, não à magia. E é a primeira entrada que
  exercita o caminho de flags, para imunidades que o sistema não publica como
  efeito.
- **`research/06_regras_conferidas_aon.md`** — os textos exatos, os slugs e os
  UUIDs conferidos arquivo a arquivo, com o que ficou em aberto.

## [0.7.0] — 2026-09-24
### Adicionado
- **O painel só mostra o que o personagem pode fazer.** Escudo não aparece para
  quem não tem o cantrip, Medicina de Batalha não aparece para quem não tem o
  talento, e Tratar Ferimentos exige ser treinado em Medicina **e** ter
  ferramentas de cura — o ponto do Healer's Toolkit que o Will levantou. Os
  requisitos são dado, não código: `requirements` no catálogo, com `when`,
  `anyOf` (para substitutos do kit) e `allOf`.
- Um contador "mostrar N indisponível(is)" abre a lista completa com o motivo de
  cada ausência. Uma lista curta sem explicação pareceria defeito.
- Três formas novas de condição: `spell:`, `item:` e `has:`.
- **Três entradas novas no catálogo** — Heroísmo, Acalmar e Impor as Mãos —
  todas SEM imunidade, de propósito: elas provam o caso negativo, que é o motor
  não inventar cooldown onde a regra não tem.
- **`data/catalog/_index.json`** (quais arquivos carregar) e
  **`_modelo.json`** (modelo comentado). Acrescentar uma família de ações passa a
  ser acrescentar um arquivo e o nome dele no índice, sem tocar em código.
- **`node testes/catalogo.test.mjs`** — invariantes do catálogo. A asserção que
  motivou o arquivo é a preocupação do Will: a Medicina de Batalha resolve pelo
  fluxo do Tratar Ferimentos e **não** herda a imunidade dele. Agora isso é
  asserção, não promessa.

### Mudado
- A etiqueta "na ficha / sem item" saiu. No lugar, a ação indisponível diz o que
  falta ("ter ferramentas de cura"), que é a informação que o jogador usa.

## [0.6.0] — 2026-09-24
Quatro apontamentos do Will sobre a 0.5.0, mais dois defeitos que o log do
teste dele denunciou sozinho.

### Corrigido
- **Os alvos nunca eram marcados.** `game.user.updateTokenTargets` não existe
  mais no Foundry 14, e o console vinha dizendo isso a cada resolução: todas as
  ações rodaram sem alvo. Agora o caminho principal é `token.setTarget`, que é
  API de placeable e não mudou. Este defeito não apareceu em nenhum dos quatro
  apontamentos — apareceu no log, o que é um bom argumento para continuar
  mandando o console inteiro.
- **O painel mostrava uma fotografia.** A etiqueta "sem item" continuava depois
  de o personagem ganhar o item, e a imunidade continuava na lista de alvos
  depois de removida à mão. Eram a mesma causa: nada redesenhava o painel. Ele
  agora ouve criação e remoção de itens, mudanças de ator, de token e do
  relógio, com 100 ms de respiro para não piscar.
- **"Sem item" no Tratar Ferimentos era mentira.** É ação básica: todo mundo
  tem, e ela não vive como item na ficha. Ações marcadas como básicas não
  recebem etiqueta nenhuma.
- **Apagar a imunidade agrupada removia TODOS os curandeiros.** Eu tinha
  interceptado só o botão direito do painel de efeitos, mas o efeito pode ser
  apagado de meia dúzia de lugares. A guarda mudou de sítio: agora qualquer
  tentativa de apagar um grupo com mais de um curandeiro é recusada e vira o
  pop-up de escolha. Confirmar sem marcar ninguém não remove nada.
- **A recarga do Escudo não vencia na hora certa.** Adiantar exatamente 10
  minutos deixava "faltam 0s" e o Escudo seguia bloqueado, porque na fronteira o
  `isExpired` do sistema ainda é falso até o EffectTracker passar. Quem decide
  agora é o relógio.

### Mudado
- **Medicina de Batalha resolve pelo fluxo do Tratar Ferimentos**, como o Will
  apontou — é a mesma perícia, o mesmo DC e a mesma tabela de cura. O
  `probe()` dele confirmou que o PF2e 8.5 não registra `battleMedicine`, então
  apontar para `treat-wounds` não é atalho, é o caminho certo. O card da
  Medicina de Batalha vai ao chat antes, para a mesa não ler "Treat Wounds".
- **O `probe()` agora diz de qual ator está falando.** No teste, a Medicina de
  Batalha apareceu como "NENHUMA" só porque o token selecionado era o paciente,
  que não tem o feat.

## [0.5.0] — 2026-09-24
Os quatro retornos do Will sobre a 0.4.0, um por um.

### Corrigido
- **A imunidade agora IMPEDE, não só avisa.** Era o defeito mais sério: o Escudo
  continuava sendo lançado e continuava afetando a personagem. Passaram a existir
  dois bloqueios — o card de chat (impede o lançamento) e a criação do efeito
  (impede a consequência mecânica) — porque só o primeiro deixaria outros
  caminhos passarem, e só o segundo deixaria a magia "acontecer" na mesa.
  Desligável em *Imunidade impede de verdade*, para quem quiser o módulo só como
  informante. O bloqueio pelo card vale apenas para recargas de quem age, como
  a do Escudo: julgar imunidade do alvo antes de saber quem é o alvo recusaria
  ações legítimas, que é um defeito pior.

### Adicionado
- **O botão Resolver funciona.** Ele marca os alvos escolhidos e aciona o
  Pathfinder 2e — o módulo não rola dados nem calcula cura, porque o sistema já
  faz isso bem. Como o PF2e já mudou a casa das ações mais de uma vez, cada ação
  declara uma CASCATA de caminhos e o motor usa o primeiro que existir na
  instalação. Se nenhum existir, o painel diz isso em vez de fingir que
  resolveu. `TrovadorAssistant.probe()` imprime o que existe aí.
- **A imunidade diz de qual curandeiro veio**: "imune ao Tratar Ferimentos de
  Azzik até 14:20 (faltam 43 min)".
- **Imunidade agrupada num efeito só.** A Medicina de Batalha é por curandeiro,
  e um efeito por curandeiro enchia o painel de ícones idênticos que não diziam
  de quem eram. Agora há um efeito com a lista dentro, e cada curandeiro mantém
  o seu próprio relógio. Quem bloqueia é a entrada; a duração do efeito só serve
  para o sistema apagar o ícone quando a última vencer.
- **Botão direito no ícone da imunidade** abre a janela que pergunta de qual (ou
  quais, ou todos) curandeiros remover. Apagar o efeito inteiro devolveria a
  ação a quem a regra não devolveu. A mesma janela abre pela lista "em vigor" do
  painel.

### Mudado
- **Botão da ficha à esquerda, com o nome ao lado do ícone.** O canto superior
  direito fica para o botão de fechar.

## [0.4.0] — 2026-09-24
### Adicionado
- **Imunidades e recargas (pedidos 3 e 4).** O módulo agora aplica, consulta e
  deixa expirar as imunidades do Tratar Ferimentos (global, 1 hora), da Medicina
  de Batalha (por curandeiro, 1 dia) e a recarga do Escudo (10 minutos). Quem
  expira continua sendo o `EffectTracker` do próprio Pathfinder 2e: o módulo não
  mantém relógio paralelo, e a imunidade aparece no painel de efeitos como
  qualquer outra.
- **Os feats que mudam a regra entram como dado, não como código.** Continual
  Recovery torna a imunidade do Tratar Ferimentos *por curandeiro* e de 10
  minutos; Godless Healing **no paciente** encurta a da Medicina de Batalha para
  1 hora.
- **Shield Block dispara a recarga sozinho.** Ao detectar o bloqueio, o cantrip
  é encerrado e a recarga de 10 minutos começa. O cantrip que apenas expira não
  gera recarga nenhuma — a regra não tem cooldown aí, e o módulo não inventa um.
  A detecção automática é heurística; o botão manual no painel é a garantia.
- **O painel do assistente, com três formas de abrir**, como o Will pediu:
  botão no cabeçalho da **ficha**, botão no **HUD do token**, e um **painel do
  Mestre no menu à esquerda** listando os tokens da cena que não estão sob
  controle de jogador — para escolher da lista em vez de caçar no mapa.
- **A lista de alvos agora explica a imunidade**: "imune a Tratar Ferimentos até
  14:20 (faltam 43 min)", em vez de sumir com o aliado.
- **`node testes/i18n.test.mjs`** — confere a paridade entre pt-BR e inglês e
  que toda chave usada no código e nos dados existe nos dois. Já na estreia
  pegou duas chaves faltando no Shield Block.

### Ainda não
O botão **Resolver** existe e está desabilitado: rolar o teste, aplicar a cura e
mandar o card ao chat é a FASE 5. Suspender as atividades de 10 minutos é a
FASE 6.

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
