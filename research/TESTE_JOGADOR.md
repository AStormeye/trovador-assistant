# Roteiro do jogador — Trovador Assistant

Para mandar a um jogador da mesa. Não precisa saber nada de programação: é
copiar, colar e olhar.

---

## O que você vai fazer (5 a 10 minutos)

Tudo que este módulo faz foi testado pelo Mestre até agora, e o Mestre é o
usuário fácil — ele enxerga todos os tokens, escreve em qualquer ficha e vê
todos os números. Você não. **O que só você consegue descobrir é onde o módulo
esbarra nas suas permissões**, e é isso que este roteiro procura.

Não tem resposta errada. Se algo não funcionar, o teste está cumprindo a função.

---

## Passo 1 — abrir o console

No Foundry, aperte **F12** (no Mac, **Cmd+Option+I**) e clique na aba
**Console**. Vai aparecer um monte de texto — é normal.

Se aparecer um aviso do navegador pedindo para você digitar algo antes de colar,
digite o que ele pedir e siga.

## Passo 2 — carregar o teste

Cole a linha abaixo no console e aperte Enter. O Will vai te mandar o arquivo
`TESTE_JOGADOR.js`; abra, selecione tudo, copie e cole no console.

Deve aparecer, em roxo:

```
[TJ] pronto. Selecione seu token e rode:  await TJ.tudo()
```

## Passo 3 — selecionar seu personagem

Clique no **seu token** no mapa. Se você não tiver token nesta cena (em modo de
exploração, por exemplo), tudo bem — o teste trata esse caso.

E **deixe a sua ficha aberta**: uma das coisas que ele confere é o botão no
cabeçalho dela.

## Passo 4 — rodar

```js
await TJ.tudo()
```

Vai sair uma sequência de linhas verdes (`ok`) e, se houver problema, vermelhas
(`FALHA`). Linhas laranja com **⚑ LIMITE** são as mais interessantes: não são
defeitos, são o módulo esbarrando em alguma coisa.

## Passo 5 — a parte mais importante

```js
await TJ.escrita()
```

Esta é a que vale a sessão. Ela tenta aplicar uma imunidade de teste **num
aliado que não é seu** — e desfaz logo em seguida. É assim que se descobre se
você, como jogador, consegue mesmo aplicar efeitos nos outros, ou se só parece
que consegue.

Se ele não achar um aliado sozinho, passe o nome:

```js
await TJ.escrita("Nome do Aliado")
```

**Nada fica aplicado no fim.** Se por algum motivo ficar, o Mestre remove com um
clique direito no ícone do efeito.

## Passo 6 — mandar o resultado

```js
TJ.relatorio()
```

Ele imprime um bloco e **copia para a área de transferência**. Cole numa mensagem
para o Will. Se a cópia não funcionar, selecione o bloco roxo no console, copie
à mão (Ctrl+C) e mande.

---

## Passo 7 — as quatro coisas que só o olho vê

O script não consegue conferir estas. São rápidas e são as que mais importam.

### 7.1 — A CD não pode aparecer para você

Com um **inimigo** na cena, abra o Assistant e escolha **Desmoralizar** (ou
Derrubar, Empurrar, Agarrar). Na linha de cada inimigo tem de aparecer:

> **CD ?**

**Se aparecer um número, avise o Will.** Esse número é do Mestre.

### 7.2 — Curar alguém que não é seu

Escolha **Tratar Ferimentos** (ou Medicina de Batalha, se você tiver), mire um
aliado **ferido que não seja seu personagem** e clique em **Resolver**.

Confira três coisas, nesta ordem:

1. o alvo fica **mirado** no mapa;
2. os **pontos de vida sobem na ficha dele**, sozinhos, sem ninguém clicar no
   coração do card;
3. aparece a **imunidade** nele, e o painel passa a dizer que ele não pode ser
   tratado de novo.

Se a cura entrar e a imunidade não (ou o contrário), é exatamente o tipo de
coisa que o Will precisa saber.

### 7.3 — Uma manobra fora de alcance

Escolha **Derrubar** e mire um inimigo **longe**. O painel tem de dizer, em
palavras, que ele está **fora de alcance**, e dizer qual é o alcance.

Se aparecer uma mensagem de erro vermelha, **copie o texto dela inteiro**.

### 7.4 — Modo exploração

Se a mesa estiver na cena regional, onde só existe o **token do grupo**: abra
sua ficha e clique no botão do Assistant.

- Ele tem de **abrir** (antes dizia "este personagem não tem token na cena").
- No topo, o **seu** nome com uma etiqueta de exploração.
- Os companheiros aparecem como **adjacente**, sem distância.
- **Desmoralizar e as outras manobras não podem listar companheiro nenhum** —
  lista vazia ali é o certo.

---

## O que anotar, aconteça o que acontecer

Mesmo que tudo funcione, três coisas ajudam:

- **Algo pareceu lento?** Quanto tempo?
- **Alguma mensagem que você não entendeu?** Copie a frase.
- **Alguma ação que você esperava ver no painel e não estava lá?** Diga qual e o
  nome do seu personagem.

---

## Se algo der muito errado

Nada aqui apaga ficha nem muda o relógio da campanha. O pior caso é uma
imunidade de teste ficar pendurada num aliado, e o Mestre remove com um clique
direito no ícone.

Se o console encher de vermelho, feche o F12 e avise. O Foundry continua
funcionando normalmente.
