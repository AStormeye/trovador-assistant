# 06 — Regras conferidas no Archives of Nethys (2026-09-24)

Levantamento feito no AON (2e.aonprd.com), versão Remaster, com os slugs e os
`_id` de efeito verificados **arquivo a arquivo** no repositório do sistema
(`github.com/foundryvtt/pf2e`, branch master). Vale R8: o que está aqui ganha da
intuição, inclusive da minha.

## 1. O que eu tinha ERRADO

### 1.1 `item:healers-tools` não existe
Eu tinha posto esse slug na lista de ferramentas. `packs/equipment/healers-tools.json`
**não existe mais**: o Remaster renomeou "healer's tools" para **healer's toolkit**.
Slugs corretos, todos confirmados por arquivo:

| item | slug | observação |
|---|---|---|
| Healer's Toolkit | `healers-toolkit` | 5 gp, o básico |
| Healer's Toolkit (Expanded) | `healers-toolkit-expanded` | +1 item bonus |
| Marvelous Medicines | `marvelous-medicines` | é explicitamente um healer's toolkit |
| Marvelous Medicines (Greater) | `marvelous-medicines-greater` | +3 |

**Não** substituem as ferramentas, embora sejam confundidos com isso:
`healers-gloves` (só dá +1 em Medicine) e **Chirurgeon** (troca a *perícia*,
Crafting no lugar de Medicine — não dispensa ferramenta nenhuma).

Nenhuma magia, cantrip, feat ou item oficial foi encontrado que dispense o
healer's toolkit. Tratado como inexistente, não como confirmado inexistente.

### 1.2 Continual Recovery não muda o escopo
Texto: *"When you Treat Wounds, your patient becomes immune for only 10 minutes
instead of 1 hour."* Ele encurta a duração e **mais nada**. Eu tinha
implementado como se também tornasse a imunidade específica de quem tratou.
Pior: o teste `condicoes.test.mjs` afirmava o meu erro, então ele passava.
Corrigido nos dois lugares na 0.8.0.

## 2. A regra que resolve o escopo de TODA imunidade

**Temporary Immunity, Player Core pg. 408:**

> "Unless the effect says it applies only to a certain creature's ability, it
> doesn't matter who created the effect."

Ou seja: **o padrão é global**, e "por conjurador" é a exceção, que precisa
estar escrita. Isso decide os três casos do catálogo de uma vez:

| efeito | texto | escopo |
|---|---|---|
| Treat Wounds | "immune to Treat Wounds actions for 1 hour" | **global** |
| Battle Medicine | "immune to **your** Battle Medicine for 1 day" | **per-origin** |
| Rousing Splash | "immune to the temporary Hit Points from rousing splash" | **global** |

O possessivo do Battle Medicine é a exceção prevista pela regra. A tríade é
prova de que a distinção é deliberada, não descuido de redação.

## 3. Textos exatos que o catálogo cita

- **Treat Wounds** (Player Core pg. 242): *"The target is then temporarily
  immune to Treat Wounds actions for 1 hour, but this interval overlaps with the
  time you spent treating (so a patient can be treated once per hour, not once
  per 70 minutes)."* → confirma `anchor: activity-start`.
  Requisito: *"You're wearing or holding a healer's toolkit."*
- **Battle Medicine** (Player Core pg. 253): *"The target is then immune to your
  Battle Medicine for 1 day."* E a regra manda usar o fluxo do Tratar
  Ferimentos: *"Attempt a Medicine check with the same DC as for Treat Wounds"* —
  então apontar a resolução para `treat-wounds` não é atalho, é a regra.
- **Godless Healing**: *"After you or an ally use Battle Medicine on you, you
  become temporarily immune to that Battle Medicine for only 1 hour, instead of
  1 day."* → feat do **paciente**, como implementado.
- **Shield** e **Glass Shield**, os dois: *"After you use Shield Block, the
  spell ends and you can't cast it again for 10 minutes."*

## 4. Identificadores de efeito verificados

| efeito | UUID |
|---|---|
| Spell Effect: Shield | `Compendium.pf2e.spell-effects.Item.Jemq5UknGdMO7b73` |
| Spell Effect: Glass Shield | `Compendium.pf2e.spell-effects.Item.oDDS6D2KTjpbA491` |
| Effect: Shield Immunity | `Compendium.pf2e.spell-effects.Item.QF6RDlCoTvkVHRo4` |
| Spell Effect: Rousing Splash | `Compendium.pf2e.spell-effects.Item.IYvzqymG4xOhqFir` |

Dois achados que mudaram decisões:

- **Não existe efeito de recarga próprio do Glass Shield.** Só existe
  `Effect: Shield Immunity`, cuja descrição fala do cantrip Escudo. Reaproveitá-lo
  faria bloquear com um impedir de lançar o outro — errado, porque são magias
  diferentes. Por isso `glass-shield-cooldown` vive em flags, sem ícone. Se o
  Will criar um efeito próprio no mundo dele, basta pôr o UUID no JSON.
- **Não existe efeito de imunidade do Rousing Splash.** A de 10 minutos é só
  texto na descrição, sem automação. É a primeira entrada do catálogo que
  exercita o caminho de flags do `CooldownRegistry`.

## 5. Detalhe fino do Rousing Splash

A imunidade é aos **PV temporários**, não à magia inteira: *"immune to the
temporary Hit Points from rousing splash"*. Pela letra, reconjurar dentro dos 10
minutos ainda permite a flat check contra dano persistente. Por isso o
`effectUuid` da entrada aponta para o efeito dos PV temporários: o bloqueio
recusa **o efeito**, não o lançamento. Bloquear a magia toda seria mais
restritivo que o texto.

## 6. Em aberto

- **Glass Shield, Heightened (3rd) = 3d4.** O salto de 1d4 para 3d4 é atípico.
  Três leituras da página deram o mesmo, mas vale conferência no PDF de Rage of
  Elements antes de qualquer automação de dano (que hoje o módulo não faz).
- **Medic Dedication**: *"Once per day, you can use Battle Medicine on a creature
  that's temporarily immune... If you're a master in Medicine, once per hour."*
  É um override de imunidade com **contador de usos**, forma que o
  `CooldownRegistry` ainda não tem. Fica para a FASE 7.
- Pontuação final das citações vem do render do AON, não do PDF. A substância
  bate; vírgulas podem variar.
