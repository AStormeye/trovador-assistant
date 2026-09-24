# Ações ofensivas — regras conferidas e dados do sistema

Pesquisa feita para o pedido do Will na 1.1.0: *"Seria interessante incorporar,
nesse estágio, as ações ofensivas certo? Bon Mott, Desmoralizar, Shove, Pull,
Disarm... Por que eles também possuem um range, também requerem uma rolagem,
alguns tem imunidades, e seria interessante já aplicar os efeitos, e com o alvo
designado eles já tem uma rolagem definida de CD (a CD não deve ser exibida para
os jogadores por Default)."*

Escopo escolhido pelo Will: **as cinco**. CD: **jogador vê "CD ?", Mestre vê o
número**.

Conferido contra o Archives of Nethys e contra o código do sistema PF2e, branch
`v14-dev` @ `eb70b9c660`, **versão 8.5.1**. Onde o texto impresso não diz, está
escrito "não verificado" — não inventei.

---

## O achado que muda o desenho

**A imunidade do Desmoralizar é POR ORIGEM, não global.**

> Regardless of your result, the target is temporarily immune to **your**
> attempts to Demoralize it for 10 minutes.

O possessivo *"your attempts"* é exatamente a exceção prevista pela regra de
Temporary Immunity (Player Core pg. 408): *"Unless the effect says it applies
only to a certain creature's ability, it doesn't matter who created the
effect."* Ou seja: o Bighorn desmoralizou o inimigo; a Sylveth ainda pode
desmoralizar o mesmo inimigo no mesmo minuto.

Isto é a **mesma forma da Medicina de Batalha**, não a do Tratar Ferimentos —
o módulo já sabe modelar isso (`scope: "per-origin"`, efeito agrupado com uma
entrada por origem). Se eu tivesse codificado a trava pelo alvo só, seria o
terceiro erro de regra deste projeto.

**O Bon Mot NÃO tem imunidade nenhuma.** Nem cláusula, nem duração, nada. É
reutilizável na hora. A única coisa que se repete no texto está na falha
crítica, e é uma penalidade em *quem falou*.

**Shove, Trip e Disarm não têm imunidade nem recarga de espécie alguma.**

---

## Tabela

| Ação | Perícia | Contra | Alcance impresso | Imunidade | Aplica | Slug no sistema |
|---|---|---|---|---|---|---|
| Bon Mot | Diplomacia (exige o **feat**) | CD de **Vontade** | **30 pés** | **nenhuma** | SC: efeito −3 Percepção/Vontade 1 min · S: −2 · **FC: −2 em si mesmo** | **não registrado** (só `game.pf2e.actions.bonMot()`) |
| Desmoralizar | Intimidação (destreinado) | CD de **Vontade** | **30 pés**, "de quem você tem ciência" | **10 min, POR ORIGEM** | SC: assustado 2 · S: assustado 1 | `demoralize` |
| Empurrar | Atletismo (destreinado) | CD de **Fortitude** | seu alcance, ou o da arma `shove` | nenhuma | SC: 10 pés · S: 5 pés · **FC: você cai** | `shove` |
| Derrubar | Atletismo (destreinado) | CD de **Reflexos** | seu alcance, a arma `trip`, ou `ranged-trip` à distância | nenhuma | SC: derrubado + 1d6 · S: derrubado · **FC: você cai** | `trip` |
| Desarmar | Atletismo (**treinado**) | CD de **Reflexos** | seu alcance, ou o da arma `disarm` | nenhuma (repetir fica **mais fácil**: +2) | SC: item no chão · S: par de efeitos · **FC: você fica desprevenido** | `disarm` |

**Nenhuma das cinco tem entrada de "Falha".** Só Sucesso Crítico, Sucesso e
(em três delas) Falha Crítica. Falhar simplesmente não faz nada — no
Desmoralizar, a imunidade nasce mesmo assim ("Regardless of your result").

**Três delas machucam QUEM AGE na falha crítica.** É a novidade em relação a
tudo que o catálogo tem hoje: até agora todo efeito ia para o alvo.

---

## "Pull" era **Reposicionar** — confirmado pelo Will

> *"São as manobras de combate padrão das perícias, disarm, push, reposition e
> trip."* — e depois: *"Inclua grapple na lista também."*

Então são **sete**: Bon Mot, Desmoralizar, Agarrar, Empurrar, Reposicionar,
Derrubar e Desarmar. O Agarrar foi pesquisado depois, e é o único que precisa de
manutenção — ver a seção no fim.

---

## Por que "Pull" não existe

Não existe ação chamada Pull no Pathfinder 2e. Pelo contexto da lista do Will
(manobras de Atletismo), há três candidatas:

| Candidata | Contra | Sucesso Crítico | Sucesso |
|---|---|---|---|
| **Derrubar** (Trip) | Reflexos | derrubado + 1d6 contundente | derrubado |
| **Reposicionar** (Reposition) | Fortitude | move até 10 pés (dentro do seu alcance) | move até 5 pés |
| **Agarrar** (Grapple) | Fortitude | restringido | agarrado |

Se a ideia era *puxar* a criatura, é **Reposicionar** — é a ação do Remaster
para "arrastar o sujeito para onde você quer", e é a única das manobras cujo
texto TEM cláusula de alcance impressa: *"It must remain within your reach
during this movement."* Se era *segurar*, é Agarrar. **Perguntar ao Will.**
Enquanto ele não disser, Derrubar é o que entra.

---

## Detalhes que vão morder na implementação

**O Bon Mot não está em `game.pf2e.actions`.** A cascata de vias do módulo vai
precisar de uma via nova, ou o `item` (o feat na ficha) resolve. O sistema
admite a lacuna no próprio código: *"keep the old action functions around until
everything has been converted"*. Existe `game.pf2e.actions.bonMot()`, função
legada, que devolve `void` — não dá para esperar o resultado por ela.

**`use()` aceita UM alvo, não uma lista.** A opção é `target` (singular),
`ActorPF2e` **ou** `TokenPF2e`. Sem ela, o sistema lê `game.user.targets` e
**descarta todos menos o primeiro**, em silêncio. Para várias vítimas, o módulo
chama `use()` uma vez por alvo. E passar um `ActorPF2e` cru deixa o token nulo,
o que zera o cálculo de distância — **passar sempre o token**.

**A CD.** `use({ difficultyClass })` aceita número, objeto `CheckDC` ou um slug
resolvido contra o alvo (`"will"`, `"fortitude"`, `"reflex"`, `"ac"`,
`"perception"`, ou uma perícia). Um slug errado **não dá erro** — cai no padrão
da ação. Validar antes de passar.

Para LER a CD do alvo, o caminho é o que o próprio sistema usa:

```js
const cd = alvo.getStatistic("will")?.dc.value ?? null;
```

Caminhos diretos também valem (`alvo.saves.will.dc.value`), com dois cuidados:
`actor.saves` é uma **classe**, não um objeto — não iterar com `Object.keys`; e
`dc.value` é um **getter computado** que refaz a soma de modificadores a cada
leitura — ler uma vez por ator e guardar, nunca dentro de laço de render.
`actor.attributes.classDC` **não** serve aqui: é a CD ofensiva de quem age.

**O alcance o sistema NÃO aplica.** Ele calcula distância e põe em roll options,
mas deixa desmoralizar do outro lado do mapa. Os 30 pés do Desmoralizar e do
Bon Mot são responsabilidade nossa — e o TargetResolver já faz isso, é só
inverter o eixo para inimigos.

**O par de efeitos do Desarmar é o mais delicado das cinco.**
`Effect: Disarm (Success)` vai no alvo e traz um `EphemeralEffect` que devolve
`Effect: Disarm (Bonus)` para quem desarmou. O +2 só aparece numa rolagem que
carregue a roll option `action:disarm` — se o módulo rolar sem ela, o bônus
some sem avisar.

**O `Effect: Bon Mot` é UM item para os três resultados.** Ele tem um
`ChoiceSet` que escolhe −3/−2/−2 por predicado sobre o grau de sucesso. Criar o
efeito sem passar o contexto do grau **abre um pop-up perguntando ao jogador** —
ou se passa o contexto, ou se pré-define `flags.pf2e.rulesSelections.penalty`.

**A penalidade de ataques múltiplos não é automática.** Empurrar, Derrubar e
Desarmar têm o trait `attack`, e o sistema não conta o MAP por você.
`use({ multipleAttackPenalty: 1 })` → −5; `2` → −10.

---

## UUIDs

```
Ações        pf2e.actionspf2e.Item.2u915NdUyQan6uKF    Demoralize
             pf2e.actionspf2e.Item.7blmbDrQFNfdT731    Shove
             pf2e.actionspf2e.Item.ge56Lu1xXVFYUnLP    Trip
             pf2e.actionspf2e.Item.Dt6B1slsBy8ipJu9    Disarm
             pf2e.actionspf2e.Item.lOE4yjUnETTdaf2T    Reposition   (se for o "Pull")
             pf2e.actionspf2e.Item.PMbdMWc2QroouFGD    Grapple      (idem)
Feat         pf2e.feats-srd.Item.0GF2j54roPFIDmXf      Bon Mot           slug bon-mot
Condições    pf2e.conditionitems.Item.TBSHQspnbcqxsmjL Frightened        slug frightened (com valor)
             pf2e.conditionitems.Item.j91X7x0XSomq8d60 Prone             slug prone
             pf2e.conditionitems.Item.AJh5ex99aV6VTggg Off-Guard         slug off-guard
Efeitos      pf2e.feat-effects.Item.GoSls6SKCFmSoDxT   Effect: Bon Mot           slug effect-bon-mot
             pf2e.other-effects.Item.PuDS0DEq0CnaSIFV  Effect: Disarm (Success)  slug effect-disarm-success
             pf2e.other-effects.Item.EpvyTaklBQAOr1eT  Effect: Disarm (Bonus)    slug effect-disarm-bonus
```

Todos esses itens têm `system.slug: null` no JSON do pacote — o Foundry deriva o
slug do nome em tempo de carga. Os slugs acima são os derivados: valem em
runtime, mas **não** adiantam num grep no repositório.

Nota de caminho, para quem for conferir: no `v14-dev` os pacotes mudaram de
lugar. É `packs/pf2e/actions/`, `packs/pf2e/feats/`, `packs/pf2e/conditions/` —
`packs/actionspf2e/` dá 404. E o branch `master` do repositório está abandonado
desde 2025-05-31; usá-lo devolve código velho.

---

## O que ainda NÃO está verificado

- **Alcance impresso de Empurrar, Derrubar e Desarmar.** Conferidas as três
  páginas de ação, a página da perícia Atletismo e a do trait `attack`: não há
  frase de alcance no texto do Remaster. Alcance corpo a corpo é convenção de
  mesa, e o sistema não aplica. Falta ler a seção de ataques corpo a corpo do
  Player Core.
- **Linha de visão / linha de efeito** para qualquer uma das cinco. Nenhuma
  menciona. O Desmoralizar exige só "ciência" do alvo.
- **Reposicionar e Agarrar** só foram pesquisadas na profundidade da tabela de
  desambiguação acima.
- Nada disto foi testado dentro do Foundry — tudo vem do código 8.5.1.

## Fontes

- [Desmoralizar](https://2e.aonprd.com/Actions.aspx?ID=2395) ·
  [Empurrar](https://2e.aonprd.com/Actions.aspx?ID=2380) ·
  [Derrubar](https://2e.aonprd.com/Actions.aspx?ID=2382) ·
  [Desarmar](https://2e.aonprd.com/Actions.aspx?ID=2383) ·
  [Bon Mot](https://2e.aonprd.com/Feats.aspx?ID=6466)
- [Temporary Immunity](https://2e.aonprd.com/Rules.aspx?ID=2316) ·
  [Atletismo](https://2e.aonprd.com/Skills.aspx?ID=36) ·
  [trait attack](https://2e.aonprd.com/Traits.aspx?ID=15)
- Sistema PF2e, `v14-dev` @ `eb70b9c660`, 8.5.1


---

## Agarrar — a exceção que precisa de manutenção

Conferido no AON ([ID 2376](https://2e.aonprd.com/Actions.aspx?ID=2376)) e no
código 8.5.1. Atletismo contra a CD de **Fortitude**, destreinado, sem
imunidade.

**É a única das sete com entrada de FALHA impressa, e a única cuja falha é
destrutiva:**

> **Failure** You fail to grab your target. If you already had the target
> grabbed or restrained **using a Grapple**, those conditions on the target end.

Repare no *"using a Grapple"*: um agarre vindo de outra fonte (uma habilidade de
monstro, uma magia) **não** cai. Para implementar isso é preciso saber de quem é
o agarre — e o sistema não guarda isso em lugar nenhum.

> **Critical Failure** If you already had the target grabbed or restrained, it
> breaks free. Your target **can either** grab you, as if it succeeded at using
> the Grapple action against you, **or** force you to fall and land prone.

Solta o alvo (obrigatório) **e** dá a ELE uma escolha entre duas coisas, ambas
caindo em quem tentou. Escolha de jogador; vai como aviso.

### As três terminações, nenhuma implementada pelo sistema

> Your target is grabbed **until the end of your next turn unless you move or
> your target Escapes**.

Conferido no código: não existe rastro de quem agarrou quem. O
`references.parent` da condição guarda um id de item do **mesmo** ator (é o que
liga o Desprevenido concedido à condição-mãe) e não tem campo para um segundo
ator. O Escape rola o teste, manda o card e **não remove condição nenhuma**. E
nada acontece quando o agarrador anda.

Ou seja: aplicar `agarrado` e ir embora deixaria a mesa com criaturas presas
para sempre. Se o módulo aplica, o módulo desfaz — é o que
`adapters/pf2e/grapple.js` faz.

### Condições concedidas: não aplicar à mão

`grabbed.json` e `restrained.json` trazem, os dois, `GrantItem` com
`inMemoryOnly: true` para **Desprevenido** e **Imobilizado**. Elas não são
documentos na ficha: são derivadas na preparação de dados e somem quando a
condição-mãe sai. Aplicar qualquer uma à mão conta o −2 de CA duas vezes e
deixa um órfão que ninguém limpa.

E `restrained.json` tem `"overrides": ["grabbed"]` — o crítico aplica **só**
Preso.

**Enxames são imunes** a agarrado, derrubado e preso, e o sistema recusa
sozinho (`creature/helpers.ts`). Isso vale também para o Derrubar e para as
falhas críticas do Empurrar e do Agarrar.

### UUIDs do Agarrar

```
Ação         pf2e.actionspf2e.Item.PMbdMWc2QroouFGD   Grapple      slug grapple
             pf2e.actionspf2e.Item.SkZAQRkLLkmBQNB9   Escape       slug escape
Condições    pf2e.conditionitems.Item.kWc1fhmv9LBiTuei Grabbed     sem valor
             pf2e.conditionitems.Item.VcDeM8A5oI6VqhbM Restrained  sem valor, overrides grabbed
             pf2e.conditionitems.Item.eIcWbB5o3pP6OIMe Immobilized concedida — NÃO aplicar
Macro        pf2e.action-macros.Macro.i95kcGLIQKOTsnv6 Grapple: Athletics
             pf2e.action-macros.Macro.gRj7xUfcpUZQLrOC Trip: Athletics
```

### Ainda em aberto no Agarrar

- **Escape.** É ação do ALVO, e o catálogo do assistente é de ações que o
  personagem faz em si ou nos outros. Quando o Escape entrar, ele chama
  `soltar()` de `grapple.js`. Por ora o Mestre remove a condição à mão e a
  marca morre junto.
- **O que "you move" inclui** — Deslocar-se só, ou qualquer movimento,
  inclusive forçado ou um Passo? O texto não qualifica. O módulo trata qualquer
  mudança de posição do agarrador como movimento, e não faz nada quando quem se
  move é o agarrado (arrastado, empurrado, teleportado): a regra não diz que o
  agarre cai nesse caso, e inventar seria pior.
- **Soltar voluntariamente.** Não há regra impressa. O Release cobre objetos na
  mão, não criaturas agarradas — o texto dele não menciona agarrado nem preso,
  e o do Agarrar não menciona Release. Decisão de Mestre.


---

## A lacuna do alcance, fechada

Eu tinha marcado o alcance das manobras de Atletismo como "não verificado" duas
versões seguidas, procurando no lugar errado. A regra existe — só não está nas
entradas das ações, e sim **nos traits das armas**. Trait `trip` (*Player Core*
pg. 283):

> You can use this weapon to Trip with the Athletics skill even if you don't
> have a free hand. **This uses the weapon's reach (if different from your
> own)** and adds the weapon's item bonus to attack rolls as an item bonus to
> the Athletics check.

Os traits `shove`, `disarm` e `grapple` repetem palavra por palavra. **O "if
different from your own" é a prova**: a frase só faz sentido se a manobra, sem
arma, usasse o seu próprio alcance. Dito por implicação, mas impresso, quatro
vezes, com as mesmas palavras.

E o `ranged-trip` mostra que Derrubar nem sempre é corpo a corpo:

> This weapon can be used to Trip with the Athletics skill at a distance up to
> the weapon's first range increment. The skill check takes a −2 circumstance
> penalty.

**Seu próprio alcance** (*Player Core* pg. 426): *"Your reach is typically 5
feet, but weapons with the reach trait can extend this."* E a tabela de Tamanho
e Alcance (pg. 421) tem **duas colunas**, o que é fácil de perder: Grande
**alto** (a maioria dos bípedes) tem 10 pés; Grande **longo** (a maioria dos
quadrúpedes) tem **5**. Dizer "Grande = 10" está certo para um ogro e errado
para um cavalo.

Armadilha de VTT, da mesma página: *"Unlike with measuring most distances,
10-foot reach can reach 2 squares diagonally."* Alcance de 10 pés **não** segue
a contagem 5/10/5 das diagonais. Quem calcula distância à mão erra nos cantos —
o `distanceTo` do sistema já trata isso quando recebe `reach`.

### Como o módulo implementa

`alcanceDeManobra` (em `adapters/pf2e/party.js`): sem arma com o trait, o
alcance é `getReach({action: "interact"})`, que é o alcance base do ator. Com
arma, `getReach({action: "attack", weapon})`. Com `ranged-trip`, o primeiro
incremento de alcance da arma.

**Não** se usa `getReach({action: "attack"})` sem arma, e a razão é concreta:
nessa forma o sistema devolve o `Math.max` do alcance de **todos** os ataques
prontos na ficha, então quem tem uma alabarda guardada "derrubaria" a 10 pés
desarmado.

**Continua não verificado:** não existe regra geral impressa ligando ações com o
trait `attack` e sem alcance declarado ao alcance corpo a corpo. O texto do
trait `attack` fala só de penalidade de ataques múltiplos.

---

## O rank da conjuração — o defeito que apareceu fechando as lacunas

Buscando os UUIDs que faltavam, apareceu isto, e vale mais que todas as lacunas
juntas: **os efeitos que escalam leem o nível do próprio documento de efeito**,
não o de quem lançou.

| Efeito | Regra | Escala por |
|---|---|---|
| Spell Effect: Shield | dureza `5*ceil(@item.level/2)` | `@item.level` |
| Spell Effect: Glass Shield | dureza 2/4/7/10/12 | `@item.level` |
| Spell Effect: Rousing Splash | PV temp `(@item.level)d4` (badge) | `@item.level` |
| Spell Effect: Heroism | +1 / +2 / +3 | `@item.level` |
| Spell Effect: Soothe | +2 fixo | — |
| Spell Effect: Lay on Hands | +2 CA fixo (−2 em morto-vivo) | — |
| Effect: Shield Immunity | sem regras | — |

`system.level.value` vem 1 de fábrica no documento do compêndio. O módulo não o
tocava. Resultado: Escudo de nível 10 com dureza 5, Rousing Splash com 1d4. Sem
erro no console.

Corrigido na 1.2.1, com teste em `testes/efeitos.test.mjs`. Nenhum dos sete
carrega `ChoiceSet`, então nenhum abre pop-up — o modo de falha aqui é mais
quieto: número errado, calado.

### UUIDs acrescentados

```
pf2e.spell-effects.Item.l9HRQggofFGIxEse   Spell Effect: Heroism        10 min, escala
pf2e.spell-effects.Item.nkk4O5fyzrC0057i   Spell Effect: Soothe          1 min, fixo
pf2e.spell-effects.Item.lyLMiauxIVUM3oF1   Spell Effect: Lay on Hands    1 RODADA, fixo
```

Os quatro UUIDs que eu já usava (Rousing Splash `IYvzqymG4xOhqFir`, Glass Shield
`oDDS6D2KTjpbA491`, Shield `Jemq5UknGdMO7b73`, Shield Immunity
`QF6RDlCoTvkVHRo4`) foram reconferidos contra o 8.5.1 e continuam válidos.
