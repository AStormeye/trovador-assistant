/**
 * Invariantes do catálogo OFENSIVO, conferidas fora do Foundry.
 *
 * Este é o arquivo de teste mais importante do projeto, e a razão é o histórico:
 * as três correções de regra que este módulo já sofreu (o Continual Recovery
 * que virou imunidade por origem sem ser, o `healers-tools` que nunca existiu,
 * o texto que dizia "imune ao Tratar Ferimentos DE Sylveth" numa imunidade
 * global) foram todas ERROS DE DADO, não de código. Nenhuma delas quebrava
 * nada: o módulo rodava liso e aplicava a regra errada.
 *
 * As manobras multiplicam essa chance por sete. E trazem duas armadilhas novas:
 *
 *   - **o alvo errado.** Três das sete punem QUEM AGIU na falha crítica. Trocar
 *     `origin` por `target` não dá erro nenhum — só derruba a pessoa errada.
 *   - **a condição em dobro.** DERRUBADO, AGARRADO e PRESO já concedem
 *     DESPREVENIDO sozinhos, pelo próprio sistema. Aplicar desprevenido junto
 *     contaria o −2 de CA duas vezes, e ninguém percebe olhando a ficha.
 *
 * Rodar:  node testes/manobras.test.mjs
 */
import fs from "node:fs";

const ler = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), "utf8"));

const catalogo = ler("../module/data/catalog/maneuvers.json");
const indice   = ler("../module/data/catalog/_index.json");
const recargas = ler("../module/data/cooldowns.json");
const ptBR     = ler("../module/lang/pt-BR.json")["TROVADOR-ASSISTANT"];
const en       = ler("../module/lang/en.json")["TROVADOR-ASSISTANT"];

const acoes = Object.entries(catalogo).filter(([k]) => !k.startsWith("_"));

let falhas = 0;
const ok = (descricao, condicao, detalhe = null) => {
  if (!condicao) falhas++;
  console.log(`${condicao ? "ok  " : "FALHA"} ${descricao}${condicao || !detalhe ? "" : ` → ${detalhe}`}`);
};

/** Resolve "TROVADOR-ASSISTANT.A.B.C" dentro de um dos arquivos de idioma. */
const existeChave = (raiz, chave) => {
  const partes = String(chave).replace(/^TROVADOR-ASSISTANT\./, "").split(".");
  let no = raiz;
  for (const p of partes) {
    if (no == null || typeof no !== "object" || !(p in no)) return false;
    no = no[p];
  }
  return typeof no === "string";
};

const GRAUS = ["criticalSuccess", "success", "failure", "criticalFailure"];
// Slugs que o `isValidDifficultyClass` do sistema aceita. Um slug fora desta
// lista NÃO dá erro no PF2e: ele cai no padrão da ação, em silêncio. Digitar
// "wil" em vez de "will" rolaria contra Vontade assim mesmo e ninguém saberia.
// Também vale QUALQUER perícia: o `isValidDifficultyClass` do sistema aceita
// as chaves de `CONFIG.PF2E.skills`, e é assim que o Escape rola contra a CD de
// Atletismo de quem está segurando.
const DEFESAS = ["will", "fortitude", "reflex", "ac", "perception", "athletics", "acrobatics"];

const OFF_GUARD  = "Compendium.pf2e.conditionitems.Item.AJh5ex99aV6VTggg";
const PRONE      = "Compendium.pf2e.conditionitems.Item.j91X7x0XSomq8d60";
const GRABBED    = "Compendium.pf2e.conditionitems.Item.kWc1fhmv9LBiTuei";
const RESTRAINED = "Compendium.pf2e.conditionitems.Item.VcDeM8A5oI6VqhbM";
const IMMOBILIZED = "Compendium.pf2e.conditionitems.Item.eIcWbB5o3pP6OIMe";

// --- o catálogo é carregado? ----------------------------------------------
ok("maneuvers está no _index.json", indice.arquivos.includes("maneuvers"),
  indice.arquivos.join(", "));
ok("as oito entradas ofensivas estão no arquivo", acoes.length === 8, `${acoes.length} encontradas`);

// --- o eixo inimigo -------------------------------------------------------
for (const [id, a] of acoes) {
  ok(`${id}: mira INIMIGOS`, a.targeting?.enemyOnly === true);
  ok(`${id}: não mira a si mesmo`, a.targeting?.allowSelf === false);
  ok(`${id}: um alvo por rolagem`, a.targeting?.maxTargets?.base === 1);
}

// --- a CD ------------------------------------------------------------------
for (const [id, a] of acoes) {
  const dc = a.resolution?.dc;
  ok(`${id}: a defesa da CD é válida ("${dc}")`, DEFESAS.includes(dc),
    `um slug inválido não dá erro no PF2e — cai no padrão da ação em silêncio`);
}
// Conferência contra o AON, ação a ação: duas contra Reflexos, três contra
// Fortitude, duas contra Vontade. Trocar uma pela outra é o erro de regra mais
// fácil de cometer aqui, porque as sete parecem intercambiáveis.
const ESPERADO = {
  demoralize: "will", "bon-mot": "will",
  grapple: "fortitude", shove: "fortitude", reposition: "fortitude",
  trip: "reflex", disarm: "reflex",
  escape: "athletics",
};
for (const [id, esperado] of Object.entries(ESPERADO)) {
  ok(`${id}: rola contra ${esperado}`, catalogo[id]?.resolution?.dc === esperado,
    `está ${catalogo[id]?.resolution?.dc}`);
}

// --- os graus --------------------------------------------------------------
for (const [id, a] of acoes) {
  for (const grau of Object.keys(a.outcomes ?? {})) {
    ok(`${id}: "${grau}" é um grau que existe`, GRAUS.includes(grau));
  }
  // Nenhuma das sete tem entrada de FALHA impressa, exceto o Agarrar.
  const temFalha = "failure" in (a.outcomes ?? {});
  ok(`${id}: entrada de falha ${id === "grapple" ? "presente" : "ausente"}`,
    temFalha === (id === "grapple"));
}

// --- em quem cai ------------------------------------------------------------
for (const [id, a] of acoes) {
  for (const [grau, regra] of Object.entries(a.outcomes ?? {})) {
    for (const passo of regra.apply ?? []) {
      ok(`${id}/${grau}: destino declarado e válido`,
        ["target", "origin"].includes(passo.to), `está "${passo.to}"`);
      ok(`${id}/${grau}: uuid de compêndio`,
        typeof passo.uuid === "string" && passo.uuid.startsWith("Compendium.pf2e."),
        passo.uuid);
    }
  }
}

// As três que punem quem agiu. Se alguma destas virar "target", a mesa derruba
// a pessoa errada e o console não diz nada.
for (const id of ["shove", "trip", "disarm"]) {
  const passos = catalogo[id].outcomes?.criticalFailure?.apply ?? [];
  ok(`${id}: a falha crítica cai em QUEM AGIU`,
    passos.length > 0 && passos.every((p) => p.to === "origin"),
    passos.map((p) => p.to).join(", ") || "nenhum passo");
}
// E o Bon Mot, que é a mesma armadilha com um efeito em vez de uma condição.
ok("bon-mot: a falha crítica cai em QUEM FALOU",
  (catalogo["bon-mot"].outcomes?.criticalFailure?.apply ?? []).every((p) => p.to === "origin"));

// --- condição em dobro ------------------------------------------------------
// DERRUBADO, AGARRADO e PRESO concedem DESPREVENIDO (e os dois últimos também
// IMOBILIZADO) sozinhos, com `inMemoryOnly`. Aplicar junto conta duas vezes.
for (const [id, a] of acoes) {
  for (const [grau, regra] of Object.entries(a.outcomes ?? {})) {
    const uuids = (regra.apply ?? []).map((p) => p.uuid);
    const carrega = uuids.some((u) => [PRONE, GRABBED, RESTRAINED].includes(u));
    ok(`${id}/${grau}: não aplica desprevenido junto com quem já o concede`,
      !(carrega && uuids.includes(OFF_GUARD)));
    ok(`${id}/${grau}: nunca aplica imobilizado à mão`, !uuids.includes(IMMOBILIZED),
      "imobilizado é concedido em memória pelo agarrado/preso — aplicar à mão deixa órfão");
  }
}
// PRESO já suprime AGARRADO pelo `overrides` do sistema: aplicar os dois no
// crítico criaria um par que o Foundry teria de desfazer sozinho.
const criticoAgarrar = (catalogo.grapple.outcomes?.criticalSuccess?.apply ?? []).map((p) => p.uuid);
ok("grapple: o crítico aplica PRESO e só", 
  criticoAgarrar.includes(RESTRAINED) && !criticoAgarrar.includes(GRABBED));
ok("grapple: o sucesso aplica AGARRADO e só",
  (catalogo.grapple.outcomes?.success?.apply ?? []).map((p) => p.uuid).join() === GRABBED);

// O agarre precisa da marca, senão não há como saber de quem ele é — e a
// cláusula "se você JÁ TINHA o alvo agarrado" fica inimplementável.
for (const grau of ["criticalSuccess", "success"]) {
  ok(`grapple/${grau}: marca quem agarrou`,
    (catalogo.grapple.outcomes[grau].apply ?? []).every((p) => p.grapple === true));
}
for (const grau of ["failure", "criticalFailure"]) {
  ok(`grapple/${grau}: solta o que estava agarrado`,
    catalogo.grapple.outcomes[grau].release === true);
}

// --- alcance de manobra ------------------------------------------------------
// Nenhuma das manobras de Atletismo imprime alcance; a regra está nos TRAITS
// DAS ARMAS ("uses the weapon's reach if different from your own"). Modelar as
// quatro como 5 pés fixos tornaria impossível derrubar com uma alabarda.
for (const id of ["shove", "trip", "disarm", "grapple", "reposition", "escape"]) {
  ok(`${id}: usa alcance de manobra`, catalogo[id].targeting?.rangeType === "maneuver",
    `está "${catalogo[id].targeting?.rangeType}"`);
  ok(`${id}: declara os traits de arma que estendem o alcance`,
    Array.isArray(catalogo[id].targeting?.maneuverTraits));
}
// O trait tem de bater com o nome da manobra, senão a arma certa não é achada.
for (const [id, esperado] of Object.entries({
  shove: ["shove"], trip: ["trip", "ranged-trip"], disarm: ["disarm"], grapple: ["grapple"],
})) {
  ok(`${id}: traits ${esperado.join("/")}`,
    JSON.stringify(catalogo[id].targeting.maneuverTraits) === JSON.stringify(esperado),
    JSON.stringify(catalogo[id].targeting.maneuverTraits));
}
// O Reposicionar não tem trait de arma correspondente; o Escape também não.
for (const id of ["reposition", "escape"]) {
  ok(`${id}: sem trait de arma (não existe um)`,
    catalogo[id].targeting.maneuverTraits.length === 0);
}

// --- o Escape fecha o laço do agarre -----------------------------------------
for (const grau of ["criticalSuccess", "success"]) {
  ok(`escape/${grau}: solta o agarre`, catalogo.escape.outcomes[grau].escape === true);
}
ok("escape: não aplica condição nenhuma",
  Object.values(catalogo.escape.outcomes).every((r) => !(r.apply ?? []).length));
ok("escape: exige estar preso de alguma forma",
  (catalogo.escape.requirements ?? []).some((r) =>
    (r.anyOf ?? []).includes("self:condition:grabbed")));
// `escape` e `release` são coisas diferentes e não podem coexistir num grau:
// um solta o que EU seguro, o outro o que seguram EM MIM.
for (const [id, a] of acoes) {
  for (const [grau, regra] of Object.entries(a.outcomes ?? {})) {
    ok(`${id}/${grau}: não mistura soltar com escapar`, !(regra.release && regra.escape));
  }
}

// --- imunidades -------------------------------------------------------------
ok("só o Desmoralizar tem imunidade",
  acoes.filter(([, a]) => (a.cooldowns ?? []).length).map(([id]) => id).join() === "demoralize");
ok("a imunidade do Desmoralizar existe em cooldowns.json",
  !!recargas["demoralize-immunity"]);
ok("…e é POR ORIGEM, porque o texto tem o possessivo ('YOUR attempts')",
  recargas["demoralize-immunity"]?.scope === "per-origin",
  `está "${recargas["demoralize-immunity"]?.scope}"`);
ok("…de 10 minutos", recargas["demoralize-immunity"]?.durationSeconds === 600);
ok("…e agrupada, para vários intimidadores virarem um ícone só",
  recargas["demoralize-immunity"]?.group === true);
// Ela nasce em QUALQUER resultado — logo mora em `cooldowns`, que não olha o
// grau, e NUNCA em `outcomes`, que olha.
ok("a imunidade não está presa a um grau de sucesso",
  !JSON.stringify(catalogo.demoralize.outcomes).includes("demoralize-immunity"));

// --- pré-requisitos ---------------------------------------------------------
ok("bon-mot exige o feat",
  (catalogo["bon-mot"].requirements ?? []).some((r) => r.when === "feat:bon-mot"));
ok("disarm exige treinamento em Atletismo",
  (catalogo.disarm.requirements ?? []).some((r) => r.when === "proficiency:athletics:trained"));
ok("escape exige estar agarrado", (catalogo.escape.requirements ?? []).length === 1);
// Ação básica e destreinada não pode exigir proficiência nem feat. O que ELA
// pode exigir é o requisito FÍSICO impresso — "at least one hand free" — que é
// outra coisa: não é permissão de personagem, é estado do momento. Confundir os
// dois foi o que deixou a mesa de 28/09 oferecer as cinco manobras a alguém com
// zero mãos livres.
const PERMISSAO = (r) => [r.when, ...(r.anyOf ?? []), ...(r.allOf ?? [])]
  .some((w) => typeof w === "string" && (w.startsWith("proficiency:") || w.startsWith("feat:")));
for (const id of ["shove", "trip", "grapple", "reposition", "demoralize"]) {
  ok(`${id}: não exige proficiência nem feat (é ação básica, destreinada)`,
    !(catalogo[id].requirements ?? []).some(PERMISSAO));
}
// Mão livre OU a arma de manobra. A exceção é impressa nos traços Disarm,
// Shove, Trip, Grapple e Ranged Trip — "even if you don't have a free hand" — e
// exigir a mão nas quatro proibiria o chicote de desarmar, que é a coisa para a
// qual aquela arma existe.
const TRACO_DA_MANOBRA = {
  shove: ["maneuver-weapon:shove"],
  grapple: ["maneuver-weapon:grapple"],
  disarm: ["maneuver-weapon:disarm"],
  trip: ["maneuver-weapon:trip", "maneuver-weapon:ranged-trip"],
};
for (const [id, tracos] of Object.entries(TRACO_DA_MANOBRA)) {
  const alt = (catalogo[id].requirements ?? []).find((r) => (r.anyOf ?? []).includes("free-hand"));
  ok(`${id}: exige mão livre OU arma de manobra`, !!alt);
  for (const traco of tracos) {
    ok(`${id}: aceita a arma com o traço ${traco.split(":")[1]}`, (alt?.anyOf ?? []).includes(traco));
  }
}
// Reposicionar é a exceção da exceção: o sistema NÃO tem traço de arma
// `reposition` (conferido em CONFIG.PF2E.weaponTraits na mesa), então a
// alternativa dele continua sendo já estar segurando o alvo.
ok("reposition: não inventa um traço de arma que não existe",
  !(catalogo.reposition.requirements ?? []).some(
    (r) => [...(r.anyOf ?? []), r.when].some((w) => String(w).includes("maneuver-weapon"))));
ok("reposition: mão livre OU já segurando o alvo",
  (catalogo.reposition.requirements ?? []).some(
    (r) => (r.anyOf ?? []).includes("free-hand") && (r.anyOf ?? []).includes("holding-grapple")));

// --- limite de tamanho ------------------------------------------------------
// "The target can't be more than one size larger than you", idêntico nas cinco.
for (const id of ["shove", "trip", "grapple", "reposition", "disarm"]) {
  ok(`${id}: limita o tamanho do alvo a um degrau acima`,
    catalogo[id].targeting?.maxTargetSizeDiff === 1);
}
for (const id of ["demoralize", "bon-mot"]) {
  ok(`${id}: NÃO limita tamanho (é ação mental, não física)`,
    catalogo[id].targeting?.maxTargetSizeDiff === undefined);
}

// --- as exceções ao limite de tamanho ---------------------------------------
// O limite impresso é um degrau, e o Titan Wrestler compra mais: "up to two
// sizes larger, or up to three if you're legendary in Athletics". As cinco
// entram, INCLUSIVE o Reposicionar — esta edição do feat o cita, e a anterior
// não citava; foi por isso que fui ler o compêndio em vez de assumir simetria.
for (const id of ["shove", "trip", "grapple", "reposition", "disarm"]) {
  const exc = catalogo[id].targeting?.sizeDiffOverrides ?? [];
  ok(`${id}: o Titan Wrestler compra o segundo degrau`,
    exc.some((o) => o.when === "feat:titan-wrestler" && o.value === 2));
  ok(`${id}: e o terceiro com Atletismo lendário`,
    exc.some((o) => (o.allOf ?? []).includes("feat:titan-wrestler")
                 && (o.allOf ?? []).includes("proficiency:athletics:legendary")
                 && o.value === 3));
  ok(`${id}: nenhuma exceção rebaixa o limite impresso`,
    exc.every((o) => o.value > (catalogo[id].targeting?.maxTargetSizeDiff ?? 1)));
}

// --- tradução ---------------------------------------------------------------
const chaves = [];
for (const [, a] of acoes) {
  chaves.push(a.label);
  for (const regra of Object.values(a.outcomes ?? {})) {
    if (regra.note) chaves.push(regra.note);
    for (const n of regra.notes ?? []) chaves.push(n);
  }
  for (const r of a.requirements ?? []) if (r.label) chaves.push(r.label);
}
chaves.push(recargas["demoralize-immunity"].label);
// Só CHAVES precisam existir nos idiomas; nome escrito ("Demoralize Immunity",
// 1.6.0) é termo de jogo e vale igual nas duas línguas.
for (const chave of [...new Set(chaves)].filter((c) => c.startsWith("TROVADOR-ASSISTANT."))) {
  ok(`chave "${chave.replace("TROVADOR-ASSISTANT.", "")}" existe nos dois idiomas`,
    existeChave(ptBR, chave) && existeChave(en, chave),
    `pt-BR ${existeChave(ptBR, chave)}, en ${existeChave(en, chave)}`);
}
for (const grau of GRAUS) {
  ok(`o nome do grau "${grau}" existe nos dois idiomas`,
    existeChave(ptBR, `Outcome.Degree.${grau}`) && existeChave(en, `Outcome.Degree.${grau}`));
}
for (const d of new Set(acoes.map(([, a]) => a.resolution?.dc))) {
  ok(`a explicação da CD "${d}" existe nos dois idiomas`,
    existeChave(ptBR, `Assist.DC.${d}`) && existeChave(en, `Assist.DC.${d}`));
}

// --- toda ação declara a regra em prosa ------------------------------------
// Não é preciosismo: `regra` é onde fica escrito POR QUE o dado é aquele, e foi
// relendo esses textos que dois erros de regra deste projeto apareceram.
for (const [id, a] of acoes) {
  ok(`${id}: tem o texto da regra`, typeof a.regra === "string" && a.regra.length > 80);
}

// --- os traços que decidem imunidade ---------------------------------------
// A mesa de 28/09 ofereceu Desmoralizar contra um Skeleton Guard, que é imune a
// `mental`. A imunidade do PF2e é um predicado sobre `item:trait:...`, e o traço
// mora na AÇÃO — se a ação não declarar os traços dela, nenhuma imunidade por
// traço pode ser detectada, e o painel volta a oferecer o impossível em silêncio.
for (const [id, a] of acoes) {
  ok(`${id}: declara os traços da ação`, Array.isArray(a.traits) && a.traits.length > 0);
}
for (const id of ["demoralize", "bon-mot"]) {
  const tr = acoes.find(([k]) => k === id)?.[1]?.traits ?? [];
  ok(`${id}: tem o traço mental (é o que a imunidade do esqueleto testa)`, tr.includes("mental"));
  ok(`${id}: tem o traço emotion`, tr.includes("emotion"));
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
