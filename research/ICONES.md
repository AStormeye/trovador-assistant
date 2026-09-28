# Ícones que faltam — Trovador Assistant

Levantado em 28/09/2026, módulo 1.4.3, medindo a instalação do Will (Foundry
14.367, PF2e 8.5.0) em vez de confiar em memória. Toda dimensão citada como
"convenção" abaixo foi conferida abrindo os arquivos reais do servidor.

---

## O que o Foundry usa hoje, medido

| Origem | Formato | Dimensão real |
|---|---|---|
| Ícones do núcleo do Foundry (`icons/…`) | WebP | **256 × 256** |
| SVGs do núcleo (`icons/svg/…`) | SVG | viewBox **512 × 512** |
| Condições do PF2e (`systems/pf2e/icons/conditions/…`) | WebP | 150 × 150 |
| Magias do PF2e (`systems/pf2e/icons/spells/…`) | WebP | 64 × 64 |

O sistema é mais antigo que o núcleo e carrega tamanhos menores por herança.
**Adote 256 × 256**: é o padrão atual do Foundry, reduz sem artefato para os
150 e os 64 do sistema, e é o que o HUD da token espera.

---

## O problema que as artes resolvem

Não é que falte ícone em quase lugar nenhum — é que o ícone que aparece hoje
**mente**. A cadeia de escolha do módulo é: `imgFrom` → **o item que foi usado**
→ `img` do JSON → `icons/svg/aura.svg`. Na prática, quando a Alisha lança
Explosão Revigorante, a imunidade que nasce disso herda o ícone da magia dela.

Funciona, e é errado de um jeito silencioso: no HUD da token, **"Escudo, a
magia ativa" e "Escudo, em recarga" ficam com o mesmo desenho**. Quem olha não
tem como saber se ganhou alguma coisa ou perdeu. Uma família de marcadores
próprios é o que separa as duas leituras — e é por isso que a lista abaixo é
curta: não preciso de 29 desenhos, preciso de poucos que digam *o que é aquilo*.

---

## Lista A — a família de marcadores (prioridade alta)

Formato **WebP**, **256 × 256**, quadrado, fundo transparente ou sangrado até a
borda. Vão aparecer a 28 px no painel e a ~24–40 px no HUD da token, então
precisam ler em miniatura: uma silhueta forte, dois ou três valores de cor, sem
texto e sem detalhe fino.

| # | Arquivo sugerido | O que representa | Onde aparece |
|---|---|---|---|
| 1 | `imunidade.webp` | **Imunidade temporária** — o alvo não pode receber isto de novo por enquanto | 7 recargas: Tratar Ferimentos, Medicina de Batalha, Bálsamo do Oceano, Pitada de Ervas, Torrente no Sangue, Pele de Espinhos, Desmoralizar |
| 2 | `recarga.webp` | **Recarga** — quem AGE é que está em espera, não o alvo | Escudo, Renascer em Pedra Viva |
| 3 | `saciedade.webp` | **Saciedade** — alimentado, não pode ser alimentado de novo | Colheita Fresca |
| 4 | `montado.webp` | **Montado** — o par de duas fichas numa token | Efeito `trovador-montado`; hoje usa o retrato da montaria e, sem retrato, cai no `mystery-man.svg` genérico |

Os três primeiros são conceitos, não coisas, então valem uma gramática comum:
mesma moldura, mesma paleta do Shapeshift, e um símbolo interno que muda. Se
houver uma marca d'água discreta da identidade do Trovador nos quatro, o HUD
passa a dizer, sem palavra nenhuma, "isto aqui é do módulo".

Vale distinguir 1 de 2 com clareza: **imunidade é sobre o ALVO, recarga é sobre
quem age**. São o mesmo mecanismo por dentro e leituras opostas em mesa.

---

## Lista B — identidade do módulo (prioridade média)

| # | Arquivo | Formato | Dimensão | Para quê |
|---|---|---|---|---|
| 5 | `assets/icone.webp` | WebP | **512 × 512** | Entrada `media.type = "icon"` no `module.json`; é o quadrado do navegador de pacotes |
| 6 | `assets/capa.webp` | WebP | **1170 × 330** | Entrada `media.type = "cover"`; é a faixa larga da listagem de pacotes do Foundry. Dimensão de convenção da plataforma — não pude medir na instalação, porque nenhum módulo instalado aqui declara `media` |
| 7 | `assets/marca.svg` | **SVG monocromático**, viewBox 512 × 512, traçado em `currentColor` | — | O botão no cabeçalho da ficha e o botão do Mestre no menu à esquerda usam hoje glifos do Font Awesome. Para usar a marca do Trovador ali, tem de ser SVG de uma cor só: a barra de controles **tinge** o ícone conforme o estado (ativo, inativo, hover), e qualquer cor embutida briga com isso |

O item 7 é o que casa com o seu pedido antigo de "a identidade visual do
Shapeshift precisa ser usada no Assistant". Se o Shapeshift já tem uma marca em
vetor, o Assistant devia ser a mesma marca com o símbolo trocado — não um
desenho novo.

---

## Lista C — o que NÃO precisa de arte

Registro para você não gastar geração à toa:

- **As 29 ações do catálogo.** A lista do painel é textual hoje, e se um dia
  ganhar ícone, o certo é puxar do item da ficha do próprio personagem: é o
  desenho que ele já associa àquela magia. Arte nossa aqui só criaria uma
  segunda memória visual competindo com a do sistema.
- **Condições do Pathfinder** (Assustado, Agarrado, Caído, Cobertura). São do
  sistema, e trocá-las por arte nossa quebraria o reconhecimento da mesa.
- **Retratos de companheiro e montaria.** Vêm da ficha do bicho.
- **Ícones de ação (1/2/3 ações, reação).** Existem no sistema.

---

## Como entregar

Ponha os arquivos em `module/assets/` com os nomes da tabela. Eu ligo cada um
no lugar certo: os quatro primeiros entram como `img` nas definições de
`data/cooldowns.json` e no efeito de montaria, e os três últimos entram no
`module.json` e no CSS do botão. A auditoria de ícones que já roda no `ready`
confirma que cada caminho existe na instalação — se algum estiver errado, o log
avisa em vez de mostrar um quadrado quebrado.

Se preferir começar por um só: o **`imunidade.webp`**. Ele sozinho cobre sete
das doze recargas e é o que hoje aparece como um borrão genérico de aura.
