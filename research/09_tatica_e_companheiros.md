# Aparar, Tomar Cobertura e companheiros animais

Pesquisa para o pedido do Will: *"Gostaria de adicionar as ações Parry (da
arma), Get Cover (apenas se o personagem estiver adjacente a uma parede ou algo
que permita a ele fazer isso), os companheiros animais possuem ações de
benefício para personagens montados, isso deveria ser incluído."*

Conferido no Archives of Nethys e no código do sistema PF2e, branch `v14-dev`,
**8.5.1**.

---

## O que o sistema JÁ faz — e portanto o módulo não refaz

Esta seção vem primeiro porque é o erro que este projeto já cometeu, ao
contrário: na 1.2.0 eu **não achei** o caminho do sistema para o Tratar
Ferimentos e declarei que ele não existia. Aqui a tentação é a oposta —
reimplementar o que já funciona.

| Coisa | O sistema faz? |
|---|---|
| Aplicar o `Effect: Parry` | **Sim**, e com trava contra aparar duas vezes |
| Aplicar o `Effect: Cover` | **Sim**, pela própria ação `take-cover` |
| Modelar os graus de cobertura | **Sim**, e bem — inclusive o caso do caído |
| **Detectar** cobertura | **Não. Nada.** |
| **Expirar** a cobertura | **Não.** A duração do efeito é `unlimited` |
| Conferir a proficiência treinada do Aparar | **Não** |
| Qualquer coisa de companheiro animal | **Não.** Nem tipo de ator, nem pacote |

---

## Aparar

Trait de arma, *Player Core* pg. 282 ([AON](https://2e.aonprd.com/Traits.aspx?ID=667)):

> This weapon can be used defensively to block attacks. While wielding this
> weapon, if your proficiency with it is trained or better, you can spend a
> single action to position your weapon defensively, gaining a **+1 circumstance
> bonus to AC** until the start of your next turn.

**+1 de circunstância, só na CA.** Não em Reflexos, não em mais nada — o
contrário da Cobertura, que pega três coisas.

**Não existe ação de Aparar.** Nem no compêndio, nem em `game.pf2e.actions`. O
sistema o expõe como **botão auxiliar de arma**, o mesmo mecanismo de Erguer o
Escudo e Sacar, e o handler dele faz:

```ts
const alreadyParrying = actor.itemTypes.effect.some((e) => e.slug === "parry");
if (alreadyParrying) return;
// ...cria Effect: Parry
```

Por isso a via do módulo é `auxiliary`: **ele aperta o botão do sistema**.
Aplicar o efeito por fora pularia a trava e empilharia dois.

O teste do sistema para saber se pode aparar, literal:

```js
weapon.isEquipped
  && weapon.system.traits.value.includes("parry")
  && !actor.rollOptions.all["self:effect:parry"]
```

**O sistema não confere a proficiência treinada** que o texto do trait exige.
Nisto o módulo é mais rigoroso, porque a lista do painel existe para mostrar só
o que a personagem pode.

`Effect: Parry` — `Compendium.pf2e.equipment-effects.Item.fRlvmul3LbLo2xvR`,
1 rodada, `turn-start`. Tem um `ChoiceSet` predicado em `weapon-parry`, que só
dispara para quem tem os feats **Defensive Armaments** ou **Twin Parry** — para
os demais não abre pop-up nenhum.

**Aparar e Erguer o Escudo são mecanismos separados**, e só compartilham o
encanamento do botão auxiliar. Os dois bônus são de circunstância na CA, então
na prática não somam — mas nada nos dados modela isso: cai do motor de
modificadores.

---

## Tomar Cobertura

*Player Core* pg. 418. O AON recusa reprodução; citado da reprodução licenciada
ORC do próprio sistema, conferida campo a campo contra o resumo do AON.

> **Requirements** You are benefiting from **standard** cover, are near a
> feature that allows you to take cover, or are prone.
>
> ...If you would have standard cover, you instead gain greater cover (+4 to AC;
> to Reflex saves against area effects; and to Stealth checks to Hide, Sneak, or
> otherwise avoid detection). Otherwise, you gain standard cover (+2). If you're
> prone, you gain greater cover **against ranged attacks**. Take Cover lasts
> until you **move from your current space**, use an **attack action**, become
> **unconscious**, or **end it as a free action**.

Três coisas que mordem:

- **STANDARD**, não "cobertura". Cobertura **menor** (+1, a que uma criatura dá)
  **não** satisfaz o requisito.
- O bônus de **Reflexos vale só contra efeitos de área**, não contra toda
  salvaguarda.
- **Caído dá cobertura maior só contra ataques à distância** — é um grau à
  parte, não a cobertura maior inteira.

| Cobertura | Bônus | Pode Esconder-se? |
|---|---|---|
| Menor | +1 **só na CA** | Não |
| Padrão | +2 em CA, Reflexos (área), Furtividade | Sim |
| Maior | +4 nas mesmas | Sim |

### O que o sistema faz, e onde para

`take-cover` é um `SimpleAction` registrado, com um campo `effect:` — e
`SimpleAction.use()` **cria o efeito sozinho**. O `Effect: Cover`
(`Compendium.pf2e.other-effects.Item.I9lfZUiCwMiGogVi`) é **um item só** com um
`ChoiceSet` de quatro graus e modificadores predicados, inclusive o
`greater-prone` que aplica na CA só contra item à distância e suprime Reflexos e
Furtividade. É bem feito.

**Mas:**

1. **Não há detecção de cobertura em lugar nenhum.** `grep` por `checkForCover`,
   `getCoverEffect`, `hasCover`, `coverLevel` no `src` inteiro: **zero**. Não há
   lógica de parede, não há cálculo de linha de visão, não há API para
   perguntar "o token A tem cobertura do token B". Cobertura, ali, é um efeito
   que alguém aplica à mão escolhendo o grau num pop-up.
2. **A duração do efeito é `unlimited`.** As quatro terminações impressas não
   acontecem. Sem intervenção, uma personagem atravessa o mapa com +2 de CA.

### O que o módulo faz

- **Detecta**: varre as paredes do Foundry e pergunta se há uma que bloqueia a
  um quadrado. Porta aberta não conta. Caído conta. Já estar sob cobertura
  padrão conta (e sobe para maior).
- **Aplica com o grau já escolhido**, escrevendo `rule.selection` antes de criar
  — o mesmo caminho que o sistema usa para o escudo-torre. Sem pop-up:
  perguntar seria pedir ao jogador que repita o que o módulo acabou de
  descobrir.
- **Expira**: movimento, ataque, inconsciência. A quarta (encerrar de graça) é
  o botão.
- E manda `options: { effect: false }` para a ação do sistema, que é a válvula
  documentada no código dele, para os dois não aplicarem o mesmo efeito.

**A detecção é uma aproximação de VTT, e está declarada como tal.** A regra fala
em "um obstáculo que poderia bloquear armas"; o que o Foundry sabe é onde estão
as paredes. Um mapa tem caixotes, pilares desenhados no piso e carroças que não
são paredes. Por isso o módulo **avisa e não recusa**: a linha diz "nenhuma
parede a menos de 5 pés" e a mesa decide. Recusar seria o módulo achando que
sabe mais que o Mestre sobre o mapa dele.

**Ressalva:** detecção automática de cobertura é recurso conhecido de módulos de
terceiros no ecossistema PF2e. Se a mesa tiver um, vale conferir conflito.

---

## Companheiros animais e personagens montados

### O achado que reordena o pedido

**O sistema PF2e 8.5.1 não tem suporte a companheiro animal.** Verificado:

- `ACTOR_TYPES` é `["army", "character", "familiar", "hazard", "loot", "npc",
  "party", "vehicle"]` — **não há `animalCompanion`**. Familiar tem tipo
  próprio; companheiro não.
- **Não existe pacote de companheiros.** Existe `familiar-abilities`, o que
  sublinha a assimetria.
- **Não existe item Support**, e `support` não está registrado em
  `game.pf2e.actions`.

Ou seja: o `pf2e-animal-companions` que aparece no log do Will **faz tudo
isso**. O módulo do Trovador vai conversar com AQUELE módulo, não com o sistema
— e eu não inspecionei o código dele. **É a maior pergunta em aberto.**

### O que a regra diz sobre montaria

**Montar Companheiros Animais**, *Player Core* pg. 207, completo:

> You or an ally can ride your animal companion as long as it is at least one
> size larger than the rider. If it is carrying a rider, the animal companion
> can use only its land Speed, and **it can't move and Support you on the same
> turn**. However, if your companion has the **mount** special ability, it's
> especially suited for riding and **ignores both of these restrictions**.

**É quase certamente isto que o Will quer dizer com "ações de benefício para
personagens montados".** O mecanismo não é uma ação nova: é que a habilidade
especial `mount` **remove a penalidade de Apoiar enquanto carrega cavaleiro**. O
benefício ao personagem montado é *o companheiro conseguir Apoiar num turno em
que se moveu*.

**Apoiar**, *Player Core* pg. 206:

> **Requirements** The creature is an animal companion.
>
> Your animal companion supports you. You gain the benefits listed in the
> companion type's Support Benefit entry. If the animal uses the Support action,
> the only other actions it can use on this turn are basic move actions to get
> into position...; if it has already used any other action this turn, it can't
> Support you.

Quem age é o **companheiro**; o benefício cai no **handler**. E o benefício é
**diferente por tipo**: Cavalo dá bônus de dano, Urso dá 1d8 cortante, Gato
deixa o alvo desprevenido, Alce deixa assustado 1. `mount` mora na entrada
**Special** da ficha do tipo.

Tipos com `mount` confirmados na parte da lista que foi lida: Cavalo, Elefante,
Alce, Antílope, Augdunar, Bacallia, Besouro, Camelo, Chetamog, Lagarto de
Carga, Girafa, Cabra. A lista completa tem ~70 tipos e **não foi lida inteira**.

### Combate montado

*Player Core* pg. 437:

> You must use the Command an Animal action to get your mount to spend its
> actions. If you don't, the animal wastes its actions.
>
> You occupy every square of your mount's space for the purpose of making
> attacks.
>
> You take a **–2 circumstance penalty to Reflex saves** while mounted.
> Additionally, **the only move action you can use is the Mount action to
> dismount**.

O feat **Ride** (`Compendium.pf2e.feats-srd.Item.Rq5wkA8DtsmbzoGV`) muda o jogo:
comandar movimento tem **sucesso automático**, e a montaria **age no seu turno,
como lacaio**. Sem ele, você rola Comandar um Animal e o bicho age no turno
dele.

### O que entrou, e o que ficou de fora

| Entrou | Por quê |
|---|---|
| **Comandar um Animal** | Registrado no sistema, Natureza vs. CD de Vontade, funciona |
| **Montar** | Registrado, `SimpleAction`, adjacente + disposto |
| **Apoiar** (parcial) | Aciona o item Support da ficha do companheiro, se houver |

| Ficou de fora | Por quê |
|---|---|
| Os benefícios de Apoiar por tipo | O sistema não traz nenhum; dependem do módulo de terceiros |
| Estado "montado" (−2 Reflexos, restrição de movimento) | Ninguém automatiza; é estado de mesa |
| Tamanho uma categoria maior, em Montar | Módulo avisa, não recusa — montaria de tamanho igual com aval do Mestre é comum |

**Pergunta para o Will, e é a que destrava o resto:** na ficha de um companheiro
animal da mesa dele, **como se chama a ação Apoiar** e o benefício está escrito
onde? Com isso, o módulo consegue aplicar o benefício certo por tipo.

---

## Não verificado

- **O `pf2e-animal-companions` por dentro**: estrutura de ator, UUIDs, se
  registra ações, se traz efeitos de Apoiar. Fora da árvore do sistema.
- **A lista completa dos ~70 tipos de companheiro** e quais têm `mount`.
- **A duração dos benefícios de Apoiar** — varia por tipo.
- **Se algum benefício é explicitamente condicionado a estar montado**, além da
  própria habilidade `mount`.
- **Trait de lacaio, Deslocamento da montaria, desprevenido e cobertura do
  cavaleiro** no Combate Montado — a página do AON não trouxe texto citável.
- **Texto exato do Tomar Cobertura no AON** — recusado; usada a reprodução ORC
  do sistema, conferida contra o resumo do AON.

## Fontes

- [Trait Aparar](https://2e.aonprd.com/Traits.aspx?ID=667) ·
  [Tomar Cobertura](https://2e.aonprd.com/Actions.aspx?ID=2307) ·
  [Cobertura](https://2e.aonprd.com/Rules.aspx?ID=2372)
- [Apoiar](https://2e.aonprd.com/Actions.aspx?ID=2665) ·
  [Tipos de Companheiro](https://2e.aonprd.com/Rules.aspx?ID=2115) ·
  [Montar Companheiros](https://2e.aonprd.com/Rules.aspx?ID=3417) ·
  [Combate Montado](https://2e.aonprd.com/Rules.aspx?ID=2434)
- Sistema PF2e `v14-dev` @ `eb70b9c660`, 8.5.1
