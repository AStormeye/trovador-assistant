# Montaria — duas fichas, uma token

Pedido do Will depois de a mesa começar a sofrer com isso:

> *"Nós já temos a ferramenta para mudar a token (o Shapeshifter, usando como
> gatilho de mudança o slug de montar, alterando a token para tamanho apropriado
> e a arte.) E já temos a ferramenta para 'realizar' a mudança através do
> assistant. Só precisamos comunicar essas duas ferramentas."*

Ele já tinha visto o desenho certo. Este documento registra como os dois módulos
conversam, e as decisões que não são óbvias.

---

## A divisão de trabalho

**O Shapeshift cuida da APARÊNCIA.** Arte e tamanho da token, disparados pelo
slug de um efeito. Ele já faz isso bem e não precisa saber o que é montaria.

**O Assistant cuida do ESTADO.** Aplica o efeito que o Shapeshift escuta,
esconde a token do bicho, mantém as duas posições juntas, e depois decide quem
leva dano, quem rola salvaguarda e em quem cai cada efeito.

**Eles não se chamam.** Conversam por um **slug configurável**, que é o
acoplamento mais fino possível entre dois módulos. Se o Shapeshift sumir, a
parte de estado continua funcionando — a token é que fica com a arte antiga.

Configuração, uma vez: em *Configurações → Trovador Assistant → Slug do efeito
"montado"* está `trovador-montado`. No Shapeshift, crie na ficha do
**personagem** uma forma disparada por esse slug, com a arte do par montado e o
tamanho da montaria.

---

## Decisões

### Quem sobrevive é a token do CAVALEIRO

Escolha do Will, e é a certa por um motivo que ele não precisou dizer: a token
continua sendo **do jogador**. A visão e a propriedade dela seguem certas. Se
sobrevivesse a do bicho, um jogador passaria o combate enxergando pelos olhos do
cavalo e sem controlar a própria token.

### A token do bicho é ESCONDIDA, nunca apagada

Apagar perderia efeitos, posição e configuração daquela token, e desmontar teria
de recriá-la do protótipo — que não é a mesma coisa. Escondida, ela volta
exatamente como estava.

### A token escondida anda junto

Sem isso, desmontar devolveria o cavalo ao ponto onde o par montou, e o grupo
atravessaria o mapa com um cavalo invisível parado lá atrás. É o tipo de coisa
que ninguém nota até desmontar do outro lado do vale.

Ao desmontar, o bicho reaparece **onde a token montada está**, e o cavaleiro é
que dá um passo para o lado — como manda a própria ação Montar: *"moving off the
mount into a space adjacent to it"*.

---

## O dano é interceptado ANTES do cálculo de resistências

Esta é a decisão técnica que mais importa, e a diferença é de regra, não de
estilo.

Se a interceptação esperasse a escrita dos pontos de vida, o número que chega
**já teria passado pelo IWR de quem estava na token** — mandá-lo para o outro
aplicaria as resistências do cavalo no cavaleiro. Um cavalo com resistência a
fogo protegeria o cavaleiro sem que ninguém percebesse.

Interceptando em `applyDamage`, quem você escolhe recebe **a rolagem inteira**, e
o sistema calcula o IWR **dele**. É a diferença entre um atalho e a regra.

Custo: embrulhar um método do sistema. Usa-se libWrapper quando existe, e um
remendo guardado quando não — e o remendo chama sempre o original.

## As salvaguardas são interceptadas DEPOIS, e isso é consciente

A rolagem de salvaguarda nasce de meia dúzia de caminhos (botão do card, ficha,
macro, outro módulo) e não há um ponto único para embrulhar sem entrar fundo no
sistema. Perguntar depois — *"X rolou Reflexos. Rolar também para Y?"* — é menos
elegante e muito mais confiável, e o resultado prático é o mesmo: os dois rolam.

Há também um botão no painel, para quando o Mestre simplesmente diz "todo mundo
faz Reflexos" e não existe card nenhum.

## Os efeitos são cancelados e recriados

`preCreateItem` é síncrono e a pergunta não é. Então o efeito original é
cancelado e o escolhido é criado depois. O `bypass` é obrigatório: sem ele, o
próprio efeito de "montado" dispararia o pop-up perguntando em quem ele deve
cair.

---

## O que entrou de brinde

- **−2 de circunstância em Reflexos** enquanto montado. É regra impressa (*Player
  Core* pg. 437) que ninguém aplicava, e agora é uma regra dentro do próprio
  efeito de montado.
- **Desmontar sozinho quando a montaria cai.** A regra não diz isso com essas
  palavras, mas deixar o par montado num cadáver é pior que a aproximação.
- **Vínculos com PAPEL** — familiar, companheiro, montaria, lacaio. Era pedido
  separado do Will e virou a base disto: é o vínculo de montaria que faz o botão
  Montar aparecer, e o de companheiro/montaria que destrava o Apoiar.

## O que NÃO entrou, e por quê

- **Mexer na barra de iniciativa.** Com o feat *Ride*, a montaria age no turno do
  cavaleiro, como lacaio — o que sugeriria tirá-la da iniciativa ao montar. Não
  entrou porque montar no meio de um encontro tem regra própria (*"it skips its
  next turn and then acts on your next turn"*) e porque mexer na iniciativa dos
  outros é o tipo de automação que o Mestre quer na mão dele.
- **Restringir o movimento do cavaleiro.** Montado, a única ação de movimento
  disponível é Montar, para desmontar. Está escrito na descrição do efeito, e
  bloquear o arrasto da token seria brigar com o Mestre no momento errado.
- **Deslocamento da montaria.** O par usa a token do cavaleiro, cujo
  deslocamento é o dele. Aplicar o do bicho exigiria sobrescrever um atributo da
  ficha durante o estado montado — reversível, mas com risco de deixar sujeira
  se o estado terminar de um jeito inesperado. Fica anotado como possível.

## Em aberto

- **Qual token o Shapeshift deve mudar** quando o *Mestre* monta um NPC em outro
  NPC: o desenho assume o cavaleiro, e para NPC isso vale igual — mas a forma do
  Shapeshift tem de estar na ficha de cada cavaleiro.
- **Dois cavaleiros na mesma montaria** (carroça, elefante de guerra). O modelo
  atual é um par; um terceiro exigiria lista em vez de ponteiro.
- **O que acontece se a cena mudar** com o par montado. O registro guarda o id da
  cena, mas o comportamento na troca não foi exercitado.
