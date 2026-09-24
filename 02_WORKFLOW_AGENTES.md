# 02 — Protocolo de Trabalho para Agentes

Mesmo protocolo do Trovador Shapeshift. Existe para permitir que agentes
desenvolvam o módulo em sessões independentes sem perder contexto nem se
contradizerem. Siga à risca.

## 1. O contrato de cada sessão

1. **Ler** (nesta ordem, sempre): `PROGRESSO.md` → `00_CONTEXTO.md` →
   `01_ARQUITETURA.md` → o `FASE_N` da fase atual → os arquivos de `research/`
   citados por ela. Não comece a codar antes disso.
2. **Confirmar a fase**: a atual é a primeira com status `pendente` ou
   `em andamento` em `PROGRESSO.md`. **Uma fase por sessão.**
3. **Executar** apenas o escopo do `FASE_N`. Trabalho de outra fase vira
   anotação em "Achados/pendências".
4. **Testar** conforme "Como testar" da fase. Sem teste passando, a fase não
   está concluída.
5. **Handoff** obrigatório: preencher o bloco no fim do `FASE_N` **e** atualizar
   a linha em `PROGRESSO.md`.

## 2. Regras invioláveis

- **R1 — Não altere as decisões D1..D10** de `00_CONTEXTO.md`. Registre a
  proposta em "Bloqueios / decisões pendentes" e aguarde o Will.
- **R2 — Uma fase por sessão.**
- **R3 — Núcleo não conhece sistema.** Nada de `game.system.id === "pf2e"` fora
  de `adapters/pf2e/`.
- **R4 — Comportamento é DADO, não código (D6).** Se automatizar uma habilidade
  nova exigir `if` no motor, a abstração está errada → registre como pendência.
- **R5 — Nunca reimplementar o que o sistema já faz.** Antes de escrever
  qualquer coisa sobre duração, imunidade ou distância, confira
  `research/00_api_pf2e.md`. O `EffectTracker`, o `isImmuneTo` e o
  `token.distanceTo` são do sistema; use-os.
- **R6 — Tempo é absoluto.** `{startedAt, endsAt}` em `worldTime`. Nunca
  contador decrescente, nunca `dt` acumulado, nunca `3600` hard-coded (use
  `TimeService.units()`).
- **R7 — Uma escrita, um cliente.** Toda mutação passa pelo GM eleito
  (`game.users.activeGM === game.user` ou `actor.primaryUpdater`).
- **R8 — Regra oficial ganha de intuição.** Divergência entre o que parece certo
  e `research/02_regras_pf2e.md` → vale a pesquisa (que é a errata do AON). Se a
  mesa quiser diferente, isso é **setting**, não hard-code (G4).
- **R9 — Todo achado vira arquivo em `research/`.**
- **R10 — Edite in-place.** Leia antes de mexer; preserve o que funciona.
- **R11 — Nada fora da pasta do módulo** no servidor do Will sem passar pelo G5.

## 3. Gates (parar e perguntar)

G1 versões divergentes · G2 dependência externa · G3 recorte do catálogo do MVP ·
G4 mudança de comportamento de regra · G5 mexer fora da pasta do módulo.
Detalhes em `00_CONTEXTO.md` §5.

## 4. Dois gates emprestados do spec-driven development

Emprestados do [spec-kit do GitHub](https://github.com/github/spec-kit) em
2026-09-18, sem adotar a ferramenta (ver `PROGRESSO.md`). São **gates de
qualidade**, não burocracia: rodam rápido e pegam o tipo de erro que já
aconteceu neste projeto.

### 4.1 Análise de consistência — antes de codar

Antes de escrever a primeira linha de uma fase, o agente faz uma passada
**somente de leitura** cruzando `00_CONTEXTO.md`, `01_ARQUITETURA.md`, o
`FASE_N` atual e os arquivos de `research/`, procurando:

- **contradição** — dois documentos mandando coisas diferentes;
- **resíduo** — decisão revogada que ficou escrita em outro lugar;
- **lacuna** — a fase pede algo que nenhum documento especifica;
- **ambiguidade** — trecho que dois agentes leriam de formas diferentes.

Ela **não edita nada**: o resultado vira uma lista em "Achados/pendências" do
`PROGRESSO.md`, e contradição sobre decisão (D1–D10) vira bloqueio (R1).

> Isto não é hipotético. Quando a FASE 0 descartou o shim de calendário, a
> setting `calendarShim` continuou viva em três arquivos, e a varredura de
> cooldowns apareceu duplicada na tabela de settings. Uma passada dessas teria
> pego na hora.

### 4.2 Checklist de requisitos — antes do handoff

Cada fase fecha com uma checklist curta sobre os **requisitos**, não sobre o
código — "testes unitários para o texto". Para cada item do escopo da fase:

- está escrito de forma verificável, ou é um desejo vago?
- alguém consegue dizer se passou, sem abrir o código?
- o critério de aceite cobre o caso de **falha**, não só o feliz?
- existe um caso-limite conhecido que o critério não toca?

A checklist vai no bloco de handoff do `FASE_N`. Item marcado significa que o
**requisito** está bom, não que a implementação está pronta.

### 4.3 Quando o teste em mesa não consegue exercitar o caminho

A FASE 3 esbarrou nisto: o escalonamento do Ward Medic não podia ser verificado
porque a personagem de teste era `untrained` em Medicine — o resultado "1 alvo"
estava certo e não provava nada. Ficar esperando a ficha certa trava a fase.

A saída é separar as duas perguntas. A **lógica** (a escada de proficiência, a
avaliação de condições, o cálculo de duração) roda fora do Foundry, com dublês,
em `testes/*.test.mjs` — `node testes/condicoes.test.mjs`. A **integração** (ler
o rank real de uma ficha, medir numa cena real) só o teste em mesa prova, e fica
registrada como pendência explícita no handoff em vez de virar um item marcado
por otimismo.

Regra prática: se um caminho não pôde ser exercitado, **não marque a caixa**.
Escreva por que não deu, e o que exatamente falta para dar.

## 5. Padrão de commit

`fase-N: <verbo no infinitivo> <o quê>` — ex.: `fase-3: implementar TargetResolver`.
Toda fase concluída fecha com um commit de handoff que atualiza `PROGRESSO.md`.
