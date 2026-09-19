# 02 — Regras do PF2e Remaster que a automação precisa respeitar

Fonte: Archives of Nethys (2e.aonprd.com), que publica o texto pós-errata.

## 1. Treat Wounds — https://2e.aonprd.com/Actions.aspx?ID=57

10 minutos · Exploration, Healing, Manipulate · Medicine · requer healer's toolkit.

| DC | Rank mínimo | Bônus de PV |
|---|---|---|
| 15 | Trained | +0 |
| 20 | Expert | +10 |
| 30 | Master | +30 |
| 40 | Legendary | +50 |

| Grau | Efeito |
|---|---|
| Sucesso crítico | 4d8 + bônus, remove *wounded* |
| Sucesso | 2d8 + bônus, remove *wounded* |
| Falha | nada |
| Falha crítica | alvo sofre 1d8 |

Tratar por **1 hora** dobra os PV recuperados.

**Imunidade — texto exato:** *"The target is then temporarily immune to Treat
Wounds actions for 1 hour, but this interval overlaps with the time you spent
treating (so a patient can be treated once per hour, not once per 70 minutes)."*

Dois pontos que a maioria das automações erra:
1. **É GLOBAL, não por curandeiro.** "Treat Wounds actions", genérico — qualquer
   curandeiro fica bloqueado. (Battle Medicine, por contraste, diz "*your*".)
2. **A janela começa no INÍCIO dos 10 min**, não no fim.

**Continual Recovery** (feat 2, Expert em Medicine) —
https://2e.aonprd.com/Feats.aspx?ID=5137 — reduz a imunidade para **10 minutos**
e a torna **por curandeiro** ("only to your Treat Wounds activities"). O alvo
pode carregar as duas imunidades ao mesmo tempo; a checagem é
*"existe imunidade global ativa? OU existe imunidade com origin = eu?"*

**Ward Medic** (feat 2, Expert) — https://2e.aonprd.com/Feats.aspx?ID=5237 —
trata **2 / 4 / 8** alvos (Expert / Master / Legendary) com **uma única rolagem**.
Qualquer implementação que assuma 1 alvo quebra aqui.

## 2. Battle Medicine — https://2e.aonprd.com/Feats.aspx?ID=5125

1 ação · mesmos DCs e mesma cura · **não remove *wounded*** ·
*"immune to **your** Battle Medicine for 1 day"* → **per-origin, 24 h**.
Imunidades de Treat Wounds e Battle Medicine são **independentes**.

**Godless Healing** (feat 2) — no **paciente**, reduz a imunidade de Battle
Medicine recebida de 1 dia para **1 hora**. Ou seja: a checagem de imunidade
consulta feats dos **dois lados**.

## 3. Refocus — https://2e.aonprd.com/Actions.aspx?ID=2621

10 minutos · Concentrate, Exploration · restaura **1** Focus Point. Pode repetir
(10 min cada) até o teto do pool (nº de focus spells conhecidas, máx. 3). Pool
cheio nas daily preparations.

*"These deeds can usually overlap with other tasks that relate to the source of
your focus spells"* → **Refocus pode sobrepor outra atividade de 10 min**. Não
force exclusividade.

## 4. Shield (cantrip Remaster) — https://2e.aonprd.com/Spells.aspx?ID=1671

1 ação · Self · dura **até o início do seu próximo turno** · +1 circunstância à
CA · habilita Shield Block · hardness 5 (+5 a cada 2 ranks).

**Texto exato:** *"After you use Shield Block, the spell ends and you can't cast
it again for 10 minutes."*

Três estados distintos — não confunda:
1. **buff ativo** (1 rodada);
2. **consumo por Shield Block** → o buff termina **imediatamente** (gatilho
   reativo, não expiração);
3. **cooldown de 10 min** → aplicado **se e somente se** o Shield Block foi usado.
   Cantrip que só expira **não** gera cooldown nenhum.

O timer é em `worldTime` (segundos), não em rodadas, para sobreviver ao fim do
combate.

## 5. Regra-mãe: Temporary Immunity — https://2e.aonprd.com/Rules.aspx?ID=2313

*"repeated applications of that effect don't affect you for as long as the
temporary immunity lasts"* — mas a imunidade **não cancela** o efeito já em curso.

## 6. Catálogo de restrições

| Nome | Alcance | Duração | Imunidade | Escopo |
|---|---|---|---|---|
| Treat Wounds | toque (1–8 alvos) | instantâneo | **1 hora** | **global** |
| Treat Wounds + Continual Recovery | idem | instantâneo | 10 min | per-origin |
| Battle Medicine | toque | instantâneo | **1 dia** | per-origin |
| Battle Medicine + Godless Healing | toque | instantâneo | 1 hora | per-origin |
| Shield (cantrip) | self | 1 rodada | 10 min **se bloqueou** | própria origem |
| Demoralize | **30 ft** | frightened 1/2 | **10 min** (qualquer resultado) | per-origin |
| Treat Poison | toque | instantâneo | até o **próximo save** | evento |
| Treat Disease | toque | ≥8 h downtime | até o **próximo save** | evento |
| Cleanse Affliction | toque | instantâneo | 1× por caso da aflição | por aflição |

### Efeitos comuns em aliados que **NÃO** geram imunidade (não bloquear!)

| Nome | Alcance | Duração |
|---|---|---|
| Heal | toque / 30 ft / emanação 30 ft | instantâneo |
| Soothe | **30 ft**, willing | 1 minuto (+2 status vs mental) |
| Heroism | **toque** | 10 minutos |
| Bless | **emanação 15 ft** (aura, expande com Sustain) | 1 minuto; counteract com *bane* |
| Lay on Hands | **toque** | instantâneo (+2 status CA por 1 rodada) |
| Harmonize Self (ex-Wholeness of Body) | self | instantâneo |
| Sound Body (ex-Restore Senses) | **toque**, willing | instantâneo |

### As cinco formas de cooldown do sistema (o motor deve cobrir todas)
1. `temporarily immune for X` · 2. `you can't do this again for X` (Shield, Rage) ·
3. `Frequency: once per day/hour` · 4. `until your next daily preparations` ·
5. cooldown **por evento** (Treat Poison/Disease).

## 7. Atividades de exploração com duração

| Atividade | Tempo |
|---|---|
| Treat Wounds | 10 min (ou 1 h para dobrar) |
| Refocus | 10 min |
| Repair | 10 min |
| Identify Magic / Identify Alchemy | 10 min |
| Affix a Talisman | 10 min |
| Compose Missive | 10 min |
| Impersonate | 10 min |
| Take a Breather | 10 min |
| Sustain an Effect (exploração) | 10 min |
| Learn a Spell | 1 hora **por rank** |
| Gather Information | 2+ horas |
| Decipher Writing | 1+ min por página |
| Coerce / Make an Impression | 1+ min |
| Rally / Call Companion / Pursue a Lead | 1 min |
| Hustle | CON mod × 10 min (mín. 10) |
| Treat Disease | downtime, ≥8 h/dia |
| Search / Scout / Avoid Notice / Investigate / Defend / Detect Magic / Follow the Expert / Cover Tracks / Repeat a Spell | contínuas (metade da velocidade) |

Fora da lista mas essenciais: **Rest for the Night** (8 h), **Daily
Preparations** (1 h), **Long-Term Rest** (dias).

> **Implicação central:** automatizar a cura sem avançar o relógio quebra o
> modelo de imunidade. As duas coisas andam juntas — é exatamente o pedido 6.

## 8. Alcance, toque, line of effect, diagonais

- **Range** = distância máxima a partir de quem cria o efeito. **Reach** = o
  quanto você alcança fisicamente (padrão 5 ft).
- **Exceção de reach:** alcance de **10 ft atinge 2 quadrados na diagonal** —
  não é o que a contagem 5/10/5 ingênua daria.
- **Touch usa o REACH DESARMADO** do conjurador, não "adjacente". E se algo
  aumenta o alcance de uma magia de toque, *"start at 0 feet and increase from
  there"* (Reach Spell → 10 ft, não 15).
- **Line of effect ≠ line of sight.** *"You have line of effect unless a creature
  is entirely behind a solid physical barrier."* Visibilidade é irrelevante;
  grade/portcullis não bloqueia; fresta de 1 pé basta.
- **Diagonais 5/10/5/10** — o contador acumula ao longo do turno e reseta no fim.
  Para *medir alcance*, conte do zero. 4 diagonais = 30 ft.
- **"You don't count as your own ally"** — magias que dizem "allies" não incluem
  o conjurador, salvo "you and your allies" (como *bless*).
- **Willing target** — Soothe, Lay on Hands, Cleanse Affliction, Sound Body exigem
  alvo willing.
- **Áreas:** emanation (de todos os lados do espaço da criatura), burst (de um
  canto), cone (quarto de círculo), line (5 ft de largura por padrão).

## Ressalvas
- Feats de Medicine levantados de fonte secundária (RPGBOT) e **não conferidos
  palavra a palavra na AoN**: Risky Surgery, Mortal Healing, Medic Dedication,
  Doctor's Visitation, Holistic Care, Legendary Medic, Forensic Medicine
  Methodology, Robust Health. Confira antes de virar JSON de catálogo.
- Bug conhecido no sistema: esses bônus são aplicados como **untyped** em vez de
  **circumstance**, empilhando indevidamente — https://github.com/foundryvtt/pf2e/issues/16287.
  O módulo deve aplicar como *circumstance*.
