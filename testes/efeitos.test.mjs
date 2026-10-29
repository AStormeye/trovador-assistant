/**
 * O RANK DA CONJURAÇÃO — o defeito mais silencioso que este projeto teve.
 *
 * Os efeitos do Pathfinder que escalam não leem o nível de quem lançou: leem o
 * nível **do próprio documento de efeito**. `Spell Effect: Shield` calcula a
 * dureza como `5*ceil(@item.level/2)`; o `Rousing Splash` dá `(@item.level)d4`
 * de PV temporários; o `Heroism` dá +1, +2 ou +3 por faixa de `@item.level`.
 *
 * O módulo criava o efeito a partir do compêndio e não tocava em
 * `system.level.value`, que vem 1 de fábrica. O Escudo de uma personagem de
 * nível 10 (rank 5, dureza 15) entrava com **dureza 5**. Sem erro, sem aviso,
 * sem nada — só o número errado na ficha, que ninguém confere no meio de um
 * combate.
 *
 * É a classe de defeito que teste de mesa não pega, e por isso ela tem teste.
 *
 * Rodar:  node testes/efeitos.test.mjs
 */
import fs from "node:fs";
import { nivelDeConjuracao } from "../module/scripts/adapters/pf2e/effects.js";

const ler = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), "utf8"));

let falhas = 0;
const ok = (descricao, condicao, detalhe = null) => {
  if (!condicao) falhas++;
  console.log(`${condicao ? "ok  " : "FALHA"} ${descricao}${condicao || !detalhe ? "" : ` → ${detalhe}`}`);
};

// --- de onde sai o rank -----------------------------------------------------
// `rank` é o rank EFETIVO, já heightened. Num cantrip ele sobe sozinho com o
// nível do personagem, e é justamente o caso do Escudo — a magia que expôs o
// defeito.
ok("magia: usa o rank efetivo (heightened)",
  nivelDeConjuracao({ type: "spell", rank: 5, system: { level: { value: 1 } } }) === 5);
ok("cantrip de nível 10: rank 5, não 1",
  nivelDeConjuracao({ type: "spell", rank: 5 }) === 5);
ok("magia sem `rank`: cai no heightenedLevel",
  nivelDeConjuracao({ type: "spell", system: { location: { heightenedLevel: 4 } } }) === 4);
ok("magia sem nada além do nível base",
  nivelDeConjuracao({ type: "spell", system: { level: { value: 3 } } }) === 3);

// --- o que NÃO pode ser carimbado -------------------------------------------
// O nível de um feat é o nível em que ele é aprendido. Carimbá-lo num efeito
// daria outro número errado — Medicina de Batalha é um feat de nível 1, e
// "rank 1" num efeito de cura não quer dizer nada.
ok("feat: NÃO vira rank", nivelDeConjuracao({ type: "feat", system: { level: { value: 1 } } }) === null);
ok("ação: NÃO vira rank", nivelDeConjuracao({ type: "action", system: { level: { value: 7 } } }) === null);
ok("sem item: null", nivelDeConjuracao(null) === null);
ok("item vazio: null", nivelDeConjuracao({}) === null);
ok("rank zero é ignorado", nivelDeConjuracao({ type: "spell", rank: 0 }) === null);
ok("rank negativo é ignorado", nivelDeConjuracao({ type: "spell", rank: -1 }) === null);

// --- o catálogo -------------------------------------------------------------
const indice = ler("../module/data/catalog/_index.json");
const acoes = {};
for (const nome of indice.arquivos) {
  const d = ler(`../module/data/catalog/${nome}.json`);
  for (const [id, spec] of Object.entries(d)) if (!id.startsWith("_")) acoes[id] = { ...spec, _arquivo: nome };
}

// Todo effectUuid declarado tem de ser um UUID de compêndio de verdade. Um
// caminho torto aqui não quebra nada: o efeito simplesmente não entra, e o
// jogador fica sem o benefício sem saber por quê.
for (const [id, a] of Object.entries(acoes)) {
  if (!a.effectUuid) continue;
  ok(`${id}: effectUuid bem formado`,
    /^Compendium\.pf2e\.[a-z-]+\.Item\.[A-Za-z0-9]{16}$/.test(a.effectUuid), a.effectUuid);
}

// As três que estavam sem efeito e ganharam um na 1.2.1.
for (const [id, uuid] of Object.entries({
  heroism: "Compendium.pf2e.spell-effects.Item.l9HRQggofFGIxEse",
  soothe: "Compendium.pf2e.spell-effects.Item.nkk4O5fyzrC0057i",
  "lay-on-hands": "Compendium.pf2e.spell-effects.Item.lyLMiauxIVUM3oF1",
})) {
  ok(`${id}: tem efeito declarado`, acoes[id]?.effectUuid === uuid, acoes[id]?.effectUuid ?? "nenhum");
}

// As que continuam SEM efeito, de propósito: elas curam, e cura não é efeito.
// Esta lista existe para uma futura sem-efeito nova ser notada em vez de passar
// despercebida.
const SEM_EFEITO_DE_PROPOSITO = [
  "treat-wounds", "battle-medicine",          // curam; a imunidade é que é efeito
  "heal", "harm",                             // curam ou ferem, sem efeito persistente
  "oceans-balm", "dash-of-herbs",             // impulsos de cura
  "torrent-in-the-blood", "fresh-produce",
  "demoralize", "bon-mot", "grapple", "shove",  // manobras: o efeito vem do GRAU
  "reposition", "trip", "disarm", "escape",
  // Tática (1.3.0). As três primeiras NÃO declaram efeito de propósito, e cada
  // uma por uma razão diferente — vale saber qual, porque a tentação de
  // "consertar" isso pondo um UUID aqui é real.
  "parry",             // o SISTEMA aplica o Effect: Parry, com trava contra dobrar
  "take-cover",        // idem Effect: Cover; o módulo só detecta e expira
  "command-an-animal", // o resultado é uma instrução ao animal, não um efeito
  "mount",             // estado de mesa; o sistema não modela montaria
  "support",           // o benefício varia por tipo de companheiro, e o sistema não traz nenhum
  // O efeito da fusão é SINTETIZADO pelo módulo (slug `trovador-fundido`), como
  // o da montaria: o sistema não modela "duas fichas, uma token", então não há
  // UUID de compêndio para apontar. Declarar um aqui seria apontar para algo que
  // não existe.
  "meld-into-eidolon",
  // FASE 10 — perícia contra a Vontade do alvo: como as manobras, o efeito
  // vem do GRAU (`outcomes`), não de um `effectUuid`.
  "scare-to-death", "pointed-question", "goblin-song",
];
const semEfeito = Object.entries(acoes).filter(([, a]) => !a.effectUuid).map(([id]) => id);
const inesperadas = semEfeito.filter((id) => !SEM_EFEITO_DE_PROPOSITO.includes(id));
ok("nenhuma ação perdeu o efeito sem explicação", inesperadas.length === 0,
  inesperadas.join(", "));

// O SISTEMA JÁ APLICA estes dois. Declarar um `effectUuid` aqui empilharia um
// segundo efeito e dobraria o bônus de circunstância — e no Aparar pularia a
// trava do próprio sistema contra aparar duas vezes. Foi a lição do Tratar
// Ferimentos ao contrário: lá eu não achei o caminho do sistema; aqui a
// tentação é ignorá-lo.
for (const id of ["parry", "take-cover"]) {
  ok(`${id}: NÃO declara efeito (quem aplica é o sistema)`, !acoes[id]?.effectUuid,
    acoes[id]?.effectUuid);
}
ok("take-cover manda o sistema NÃO aplicar o efeito dele",
  acoes["take-cover"]?.resolution?.options?.effect === false,
  "sem `options: { effect: false }` o sistema aplica o dele e o módulo o dele — dois");
ok("take-cover está marcado como ação de cobertura",
  acoes["take-cover"]?.coverAction === true);
ok("parry vai pela via auxiliar do sistema",
  acoes.parry?.resolution?.via?.[0] === "auxiliary" && acoes.parry?.resolution?.auxiliary === "parry");

// E o contrário: uma manobra NÃO deve ganhar effectUuid, porque o efeito dela
// depende do grau de sucesso e mora em `outcomes`.
const manobrasComEfeito = Object.entries(acoes)
  .filter(([, a]) => a.outcomes && a.effectUuid).map(([id]) => id);
ok("nenhuma manobra mistura effectUuid com outcomes", manobrasComEfeito.length === 0,
  manobrasComEfeito.join(", "));

console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
