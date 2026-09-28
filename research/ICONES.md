# Artes que faltam — Trovador Assistant 1.4.4

Levantado medindo a instalação do Will (Foundry 14.367, PF2e 8.5.0) em vez de
confiar em memória.

## Formato, medido no servidor

| Origem | Formato | Dimensão real |
|---|---|---|
| Ícones do núcleo do Foundry (`icons/…`) | WebP | **256 × 256** |
| SVGs do núcleo (`icons/svg/…`) | SVG | viewBox **512 × 512** |
| Condições do PF2e | WebP | 150 × 150 |
| Magias do PF2e | WebP | 64 × 64 |

**Adote 256 × 256 WebP.** É o padrão atual do núcleo, reduz sem artefato para os
150 e os 64 que o sistema carrega por herança, e é o que o HUD da token espera.
PNG também serve; WebP pesa menos e o Foundry prefere.

## O problema que as artes resolvem

Quase não falta ícone — o que aparece hoje **mente**. A cadeia de escolha é
`imgFrom` → **o item que foi usado** → `img` do JSON → `icons/svg/aura.svg`.
Na prática, quando a Alisha lança Explosão Revigorante, a imunidade que nasce
disso herda o ícone da magia dela.

Funciona, e erra em silêncio: no HUD da token, **"Escudo, a magia ativa" e
"Escudo, em recarga" ficam com o mesmo desenho**. Quem olha não sabe se ganhou
ou perdeu alguma coisa. É isso que uma família de marcadores próprios separa —
e é por isso que a lista é curta.

---

## Lista A — a família de marcadores

**WebP, 256 × 256, quadrado, fundo transparente.** Vão aparecer a 28 px no
painel e a 24–40 px no HUD, então precisam ler em miniatura: silhueta forte,
dois ou três valores de cor, sem texto, sem detalhe fino. Os quatro devem
compartilhar moldura e paleta — é a moldura comum que diz "isto é do módulo"
sem precisar de palavra.

**1. `imunidade.webp`** — *cobre 7 das 12 recargas.* Comece por este.
O alvo não pode receber isto de novo por enquanto. A ideia é **recusa gentil,
não proibição**: uma superfície que repele o que chega, não um escudo de
combate nem um sinal de trânsito. Uma silhueta fechada com uma onda ou um
brilho batendo e se espalhando na borda funciona. Evite cadeado e X — dizem
"erro", e isto não é erro, é "espere um pouco".

**2. `recarga.webp`** — Escudo, Renascer em Pedra Viva.
A leitura é o **oposto da 1, e a diferença tem de ser óbvia em miniatura**:
imunidade é sobre o ALVO, recarga é sobre QUEM AGE. Aqui cabe tempo passando —
ampulheta, arco se preenchendo, brasa reacendendo. Se as duas artes forem
igualmente "circulares e brilhantes", a distinção morre a 28 px.

**3. `saciedade.webp`** — Colheita Fresca.
Alimentado: não adianta oferecer mais. Registro quente e vegetal, oposto ao
metálico das outras duas — pão, folha, taça baixa. É o marcador mais doméstico
da família e pode parecer.

**4. `montado.webp`** — efeito `trovador-montado`.
Hoje usa o retrato da montaria, e cai num genérico quando não há retrato. O
desenho é **duas silhuetas virando uma**, não um cavalo: serve para grifo,
camelo e eidolon. Se der para ler como "dois corpos, um contorno", também
cobre o Fundir-se no Eidolon, que entrou na 1.4.4.

---

## Lista B — identidade do módulo

**5. `assets/icone.webp`** — WebP, **512 × 512**.
Entrada `media.type = "icon"` no manifesto: é o quadrado do navegador de
pacotes. Deve ser irmão do ícone do Shapeshift, não um desenho novo.

**6. `assets/capa.webp`** — WebP, **1170 × 330**.
Entrada `media.type = "cover"`, a faixa larga da listagem. Dimensão de
convenção da plataforma: é a única da lista que **não** pude medir, porque
nenhum módulo instalado aqui declara `media`.

**7. `assets/marca.svg`** — **SVG monocromático**, viewBox **512 × 512**,
traçado em `currentColor`, sem `fill` fixo.
Para o botão no cabeçalho da ficha e o do Mestre no menu à esquerda, que hoje
usam glifos do Font Awesome. Tem de ser de uma cor só: a barra de controles
**tinge** o ícone conforme o estado, e qualquer cor embutida briga com isso.
Uma forma fechada e legível a 16 px — a marca do Shapeshift com o símbolo
trocado, que é exatamente o seu pedido de identidade compartilhada.

---

## Lista C — o que NÃO precisa de arte

- **As 30 ações do catálogo.** A lista do painel é textual, e se ganhar ícone o
  certo é puxar do item da ficha do personagem: é o desenho que ele já associa
  àquela magia. Arte nossa criaria uma segunda memória visual competindo com a
  do sistema.
- **Condições do Pathfinder** (Assustado, Agarrado, Caído, Cobertura). Trocá-las
  quebraria o reconhecimento da mesa.
- **Retratos de companheiro, montaria e eidolon.** Vêm da ficha.
- **Ícones de ação (1/2/3 ações, reação).** Já existem no sistema.

---

## Como entregar

`module/assets/`, com os nomes da tabela. Eu ligo cada um: os quatro primeiros
entram como `img` nas definições de `data/cooldowns.json` e no efeito de
montaria, e os três últimos no `module.json` e no CSS do botão. A auditoria que
já roda no `ready` confirma que cada caminho existe na instalação — caminho
errado vira aviso no log, não quadrado quebrado na tela.
