# 05 — Geometria de alcance, área e linha de efeito no PF2e

Levantado em 2026-09-24, direto da Archives of Nethys (Player Core, Remaster),
depois que o Will perguntou se as retas não seriam traçadas "de um canto do
espaço do personagem até o primeiro canto do espaço do alvo".

## A resposta curta

**Essa formulação não existe em Pathfinder 2e.** É o procedimento de
cobertura/linha de visão do **D&D 5e** (e de edições anteriores baseadas em
cantos). Em PF2e, "canto" aparece em exatamente três lugares, nenhum deles sendo
uma reta entre duas criaturas.

## O que cada regra diz, com o texto

| Regra | De onde se traça / origina | Texto |
|---|---|---|
| **Cover** ([2372](https://2e.aonprd.com/Rules.aspx?ID=2372)) | **centro a centro** | *"If you're uncertain or need to be more precise, draw a line from the center of your space to the center of the target's space."* Se a linha cruza terreno ou objeto → standard cover; se cruza uma criatura → lesser cover. Para áreas: *"draw the line from the effect's point of origin to the center of the creature's space."* |
| Cover, circunstâncias especiais ([2374](https://2e.aonprd.com/Rules.aspx?ID=2374)) | canto **só como exceção do Mestre** | *"the GM might measure cover from an edge or corner of your space instead of your center."* E normalmente *"takes an action to set up"*. |
| **Line of effect** ([2382](https://2e.aonprd.com/Rules.aspx?ID=2382)) | **não há geometria de grid** | *"You have line of effect unless a creature is **entirely** behind a solid physical barrier."* · *"Usually a 1-foot-square gap is enough to maintain a line of effect, though the GM makes the final call."* · *"Visibility doesn't matter for line of effect."* |
| **Burst** ([2384](https://2e.aonprd.com/Rules.aspx?ID=2384)) | **de um canto de um quadrado** | *"issues forth in all directions from a single corner of a square within the range"*; atinge *"each creature whose space (or even one square of its space) is within the burst."* |
| **Cone** | borda de um quadrado do seu espaço, ou canto se diagonal | *"the first square of that cone must share an edge with your space if you're aiming orthogonally, or it must touch a corner of your space if you're aiming diagonally."* Criatura Grande+: *"the first square can run along the edge of any square of your space."* |
| **Emanation** | **de cada lado do seu espaço** | *"issues forth from each side of your space"* — e por isso *"an emanation from a Large or larger creature affects a greater overall area."* |
| **Line** (a área) | "from you" — ponto exato **não especificado** | *"A line shoots forth from you, following a straight path in a direction of your choosing."* Atinge *"each creature whose space it overlaps."* |
| **Range** entre criaturas | ponto de medição **não especificado** | A contagem é por quadrados com a diagonal 5/10 alternada. A regra de reach se declara exceção: *"Unlike with measuring most distances, 10-foot reach can reach 2 squares diagonally."* |

## O que isso valida ou derruba na implementação

### Linha de efeito — a amostragem múltipla está CERTA, e por um motivo melhor do que eu tinha

Eu havia justificado a amostragem de vários pontos pela frase da fresta de 30 cm.
A justificativa mais forte é outra, e é textual: *"unless a creature is
**entirely** behind a solid physical barrier"*. **"Entirely"** significa que
basta qualquer parte do alvo estar exposta para haver linha de efeito. Uma única
reta centro a centro reprovaria um alvo cuja metade está à vista — contrariando
a palavra da regra.

Ou seja: a intuição do Will (não pode ser uma reta rígida só) estava certa,
mesmo a regra que ele lembrou sendo de outro sistema.

**Não usar centro a centro para linha de efeito.** Centro a centro é o
procedimento de **cobertura** — outra mecânica, com outro efeito (bônus de CA),
que este módulo ainda não trata.

### Medição de alcance — delegar ao sistema continua certo

A regra **não diz** de que ponto do espaço se mede o alcance. O helper do
sistema (`token.distanceTo` → `measureDistanceCuboid`) mede **borda a borda**.
Como não há regra para contradizer, seguir o sistema é a decisão certa: garante
que o módulo nunca mostre um número diferente do que o PF2e usa nas próprias
regras. (Ver A10 em `00_CONTEXTO.md`.)

### Emanação e burst com criaturas Grandes — corretos por consequência

Como a medição é borda a borda, uma emanação de 15 pés partindo de um token
Grande já alcança 15 pés **a partir das bordas dele**, que é exatamente o que a
regra descreve (*"the sides of a creature's space are the starting point"*). E
como o alvo entra pela borda mais próxima, basta um quadrado do espaço dele
estar na área — igual ao texto do burst. Nada a mudar.

### Pendências que esta pesquisa abre

- **Burst não é implementado como burst.** Hoje `rangeType: "burst"` cai no mesmo
  caminho de `ranged`: raio a partir de quem age. Um burst de verdade se origina
  de um **canto de quadrado escolhido dentro do alcance**, não do conjurador. Isso
  só importa quando o catálogo ganhar uma magia de burst (FASE 7); anotado para lá.
- **Cone e line** têm a mesma situação: não há tratamento de área direcional.
  Mesma fase.
- **Cover** (centro a centro) não é assunto deste módulo por ora. Se um dia for,
  é esta a regra a seguir — e ela é diferente da de linha de efeito.

## Fontes
Cover [2372](https://2e.aonprd.com/Rules.aspx?ID=2372) · Cover and Large Creatures [2373](https://2e.aonprd.com/Rules.aspx?ID=2373) · Special Circumstances [2374](https://2e.aonprd.com/Rules.aspx?ID=2374) · Effects [2377](https://2e.aonprd.com/Rules.aspx?ID=2377) · Range and Reach [2379](https://2e.aonprd.com/Rules.aspx?ID=2379) · Line of Effect [2382](https://2e.aonprd.com/Rules.aspx?ID=2382) · Area [2384](https://2e.aonprd.com/Rules.aspx?ID=2384) · Grid Movement [2356](https://2e.aonprd.com/Rules.aspx?ID=2356) · Diagonal Movement [2357](https://2e.aonprd.com/Rules.aspx?ID=2357) · Size, Space, and Reach [2359](https://2e.aonprd.com/Rules.aspx?ID=2359)
