# Artes do Trovador Assistant — dimensões, prompts e entrega

Versão 1.4.4. As dimensões foram medidas na instalação do Will (Foundry 14.367,
PF2e 8.5.0), não tiradas de memória.

---

## 1. Como entregar

**Gere em PNG, no maior tamanho que sair, e jogue os arquivos numa pasta.** Eu
converto. A máquina tem ImageMagick e Pillow 12.3, então PNG → WebP no tamanho
certo é um comando — use `ferramentas/converter_icones.py`, que já corta,
redimensiona e nomeia tudo.

Nomeie os PNG com o nome da tabela (`imunidade.png`, `recarga.png`…). O script
reconhece pelo nome e aplica a dimensão de destino sozinho.

| Arquivo | Dimensão final | Formato final |
|---|---|---|
| `imunidade` | 256 × 256 | WebP |
| `recarga` | 256 × 256 | WebP |
| `saciedade` | 256 × 256 | WebP |
| `montado` | 256 × 256 | WebP |
| `icone` | 512 × 512 | WebP |
| `capa` | 1170 × 330 | WebP |
| `marca` | — | SVG (ver seção 5) |

**Por que 256:** os ícones do núcleo do Foundry são 256 × 256 WebP — medi os
arquivos do servidor. As condições do PF2e são 150 e as magias 64, herança de
versões antigas; 256 reduz limpo para as duas.

**Fundo:** sangrado, sem transparência. É a convenção do Foundry — os ícones do
núcleo são quadros cheios, com arte até a borda. Não peça fundo transparente ao
gerador: além de ele errar quase sempre, ficaria fora do padrão do sistema.

---

## 2. O que as artes resolvem

Quase não falta ícone — o que aparece hoje **mente**. Quando a Alisha lança
Explosão Revigorante, a imunidade que nasce disso herda o ícone da magia dela.
No HUD da token, **"Escudo, a magia ativa" e "Escudo, em recarga" ficam com o
mesmo desenho**. Quem olha não sabe se ganhou ou perdeu alguma coisa.

Daí a regra que governa todos os prompts abaixo: os quatro marcadores têm de
**compartilhar moldura e paleta** — é a moldura comum que diz "isto é do
módulo" sem palavra nenhuma — e **diferir na silhueta central**, que é a única
coisa legível a 28 px.

---

## 3. O bloco comum

Cole **antes** de cada prompt da seção 4. É ele que faz as quatro artes
parecerem uma família.

```
Square game icon, full-bleed painterly digital illustration, centered
symmetrical composition, dark arcane fantasy style. Deep plum and wine
background (#6a1060 to #7a0f3a vertical gradient), subject rendered in warm
amber and orange light (#f06000, #f4922e) with pale violet-white highlights
(#f2ecf5). Thin ornate border inset a few pixels from the edge, drawn in
muted violet (#9a3a90), same border on every icon of the set. Strong dark
value behind a bright subject so the silhouette reads at 28 pixels. No text,
no letters, no numbers, no watermark, no human faces, no fine filigree
detail. Flat even lighting, no perspective, no drop shadow outside the frame.
```

Regra de ouro: se você precisar aproximar a imagem para entender o que é, ela
falhou. Essas artes vivem a 28 px no painel e a 24–40 px no HUD.

---

## 4. Os quatro marcadores (256 × 256)

### `imunidade.png` — comece por este
Cobre **7 das 12 recargas**: Tratar Ferimentos, Medicina de Batalha, Bálsamo do
Oceano, Pitada de Ervas, Torrente no Sangue, Pele de Espinhos, Desmoralizar.
Diz *"este alvo não pode receber isto de novo por enquanto"*.

A leitura é **recusa gentil, não proibição** — não é erro, é "espere um pouco".

```
[bloco comum] + A smooth convex dome of pale violet light seen head-on,
filling most of the frame. A wave of warm amber energy strikes the dome and
spreads outward along its surface in concentric ripples, dissipating before
the border. The dome is intact and calm; the energy is the thing being turned
away. No shield shapes, no crosses, no padlocks, no prohibition signs.
```

### `recarga.png`
Escudo e Renascer em Pedra Viva. Diz *"quem age está em espera"*.

**Tem de ser inconfundível contra a `imunidade` em miniatura.** Imunidade é
sobre o ALVO; recarga é sobre QUEM AGE. Se as duas saírem igualmente "circular
e brilhante", a distinção morre a 28 px — aqui a ideia é **tempo passando**.

```
[bloco comum] + A thick circular arc, like a ring gauge, filling roughly two
thirds of the way around the frame and left open at the top. The filled part
glows hot amber; the empty part is dull ash grey. At the center, a single
ember rekindling, small and bright. The shape is angular and mechanical, not
soft or organic. No hourglass, no clock face, no numerals, no dome.
```

### `saciedade.png`
Colheita Fresca. Diz *"já está alimentado, não adianta oferecer mais"*.

É o marcador mais doméstico da família e pode parecer — registro quente e
vegetal, oposto ao metálico dos outros dois.

```
[bloco comum] + A shallow wooden bowl seen from slightly above, holding a
round loaf of bread and one broad green leaf, warm amber light pooling in the
bowl. Rustic, generous, still. Nothing is being offered or taken — the meal is
finished. No hands, no cutlery, no table, no steam.
```

### `montado.png`
O efeito `trovador-montado` — e, se der certo, também o Fundir-se no Eidolon,
que entrou na 1.4.4.

**Não desenhe um cavalo.** O mesmo efeito serve para grifo, camelo e eidolon. O
desenho é **duas silhuetas virando uma**.

```
[bloco comum] + Two overlapping creature silhouettes in solid dark violet,
one large and four-legged, one smaller and upright on its back, merged into a
single continuous outline rimmed in amber light. The two bodies read as one
shape. Pure silhouette, no anatomical detail, no species markers, no reins,
no saddle, no wings.
```

---

## 5. Identidade do módulo

### `icone.png` — 512 × 512
Entrada `media.type = "icon"` no manifesto: o quadrado do navegador de pacotes.
Deve ser **irmão do ícone do Shapeshift**, não um desenho novo — se você me
mandar o do Shapeshift, eu descrevo o par exato. Sem ele, o ponto de partida:

```
[bloco comum, sem a linha da borda] + A stylized lute silhouette crossed with
a rising amber flame, centered, filling the frame edge to edge. Emblem-like
and heraldic rather than illustrative. Readable as a single mass at 32 pixels.
```

### `capa.png` — 1170 × 330
Entrada `media.type = "cover"`, a faixa larga da listagem. **É a única dimensão
desta lista que não pude medir** — nenhum módulo instalado aqui declara `media`,
então é convenção da plataforma.

```
Wide cinematic banner, 1170x330, dark arcane fantasy. A dim tavern or
campfire scene in deep plum and wine (#6a1060, #7a0f3a), a single warm amber
light source (#f06000) on the left third. The right two thirds are quiet
gradient with almost nothing in them, so a title can sit there. Painterly,
low contrast in the empty area, no text, no logo, no characters facing the
viewer.
```

### `marca.svg` — deixe comigo
O botão na ficha e o do Mestre no menu à esquerda precisam de **SVG
monocromático**, traçado em `currentColor`, sem cor embutida: a barra de
controles **tinge** o ícone conforme o estado, e qualquer cor fixa briga com
isso. Gerador de imagem não produz isso, e a máquina não tem `potrace` nem
`inkscape` para vetorizar um PNG.

**Eu escrevo esse SVG à mão** — é código, não desenho. Me diga só se prefere
que ele seja a marca do Shapeshift com o símbolo trocado (me mande o SVG dele)
ou uma forma geométrica nova.

---

## 6. O que NÃO precisa de arte

Registro para você não gastar geração à toa:

- **As 30 ações do catálogo.** A lista do painel é textual, e se ganhar ícone o
  certo é puxar do item da ficha do personagem: é o desenho que ele já associa
  àquela magia. Arte nossa criaria uma segunda memória visual competindo com a
  do sistema.
- **Condições do Pathfinder** (Assustado, Agarrado, Caído, Cobertura). Trocá-las
  quebraria o reconhecimento da mesa.
- **Retratos de companheiro, montaria e eidolon.** Vêm da ficha.
- **Ícones de ação (1/2/3 ações, reação).** Já existem no sistema.

---

## 7. Depois que você gerar

```
python3 ferramentas/converter_icones.py <pasta-com-os-png>
```

Ele converte, redimensiona, grava em `module/assets/` e diz o que entrou e o
que faltou. Depois eu ligo cada arquivo no lugar: os quatro marcadores entram
como `img` nas definições de `data/cooldowns.json` e no efeito de montaria, e
os dois últimos no `module.json`. A auditoria que já roda no `ready` confirma
que cada caminho existe na instalação — caminho errado vira aviso no log, não
quadrado quebrado na tela.
