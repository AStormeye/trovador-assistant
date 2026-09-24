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
| Empurrar | Atletismo (destreinado) | CD de **Fortitude** | **não verificado** | nenhuma | SC: 10 pés · S: 5 pés · **FC: você cai** | `shove` |
| Derrubar | Atletismo (destreinado) | CD de **Reflexos** | **não verificado** | nenhuma | SC: derrubado + 1d6 · S: derrubado · **FC: você cai** | `trip` |
| Desarmar | Atletismo (**treinado**) | CD de **Reflexos** | **não verificado** | nenhuma (repetir fica **mais fácil**: +2) | SC: item no chão · S: par de efeitos · **FC: você fica desprevenido** | `disarm` |

**Nenhuma das cinco tem entrada de "Falha".** Só Sucesso Crítico, Sucesso e
(em três delas) Falha Crítica. Falhar simplesmente não faz nada — no
Desmoralizar, a imunidade nasce mesmo assim ("Regardless of your result").

**Três delas machucam QUEM AGE na falha crítica.** É a novidade em relação a
tudo que o catálogo tem hoje: até agora todo efeito ia para o alvo.

---

## "Pull" — provavelmente é **Reposition**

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
