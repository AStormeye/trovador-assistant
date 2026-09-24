/**
 * Invariantes do catálogo, fora do Foundry.
 *
 * O catálogo é DADO (D6), e dado errado não quebra nada: ele só faz a coisa
 * errada em silêncio, em mesa, no meio da sessão. Este teste é a rede.
 *
 * A asserção que motivou o arquivo foi a preocupação do Will:
 *   *"se puxar o Treat Wounds e aplicar num personagem, devido a ser alvo de
 *   Battle-Medicine, temos que cuidar pra não aplicar 2 imunidades"*
 * A Medicina de Batalha resolve PELO fluxo do Tratar Ferimentos, e isso não
 * pode fazê-la herdar a imunidade do Tratar Ferimentos. Aqui isso deixa de ser
 * promessa e vira asserção.
 *
 * Rodar:  node testes/catalogo.test.mjs
 */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { atende } from "../module/scripts/core/condicoes.js";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const ler = (p) => JSON.parse(readFileSync(join(raiz, "module", p), "utf8"));

let falhas = 0;
const conferir = (descricao, ok, detalhe = "") => {
  if (!ok) falhas++;
  console.log(`${ok ? "ok  " : "FALHA"} ${descricao}${ok || !detalhe ? "" : ` → ${detalhe}`}`);
};

// --- carregar exatamente como o módulo carrega ---------------------------

const indice = ler("data/catalog/_index.json");
const cooldowns = ler("data/cooldowns.json");
const acoes = {};
for (const nome of indice.arquivos) {
  const dados = ler(`data/catalog/${nome}.json`);
  for (const [id, spec] of Object.entries(dados)) {
    if (id.startsWith("_")) continue;
    conferir(`${id} não está duplicado entre arquivos`, !(id in acoes), `também em outro arquivo`);
    acoes[id] = { id, arquivo: nome, ...spec };
  }
}
conferir(`_index.json lista arquivos que existem (${indice.arquivos.length})`, true);
console.log(`     ações carregadas: ${Object.keys(acoes).join(", ")}\n`);

// --- 1. todo cooldown citado existe --------------------------------------

for (const a of Object.values(acoes)) {
  for (const id of a.cooldowns ?? []) {
    conferir(`${a.id} → cooldown "${id}" existe`, id in cooldowns);
  }
}

// --- 2. resolução emprestada NÃO empresta cooldown ------------------------

const bm = acoes["battle-medicine"];
conferir("battle-medicine resolve pelo fluxo do treat-wounds",
  bm?.resolution?.action === "treat-wounds", `action = ${bm?.resolution?.action}`);
conferir("battle-medicine NÃO herda a imunidade do treat-wounds",
  JSON.stringify(bm?.cooldowns) === JSON.stringify(["battle-medicine-immunity"]),
  JSON.stringify(bm?.cooldowns));
conferir("treat-wounds continua com a imunidade dele, e só ela",
  JSON.stringify(acoes["treat-wounds"]?.cooldowns) === JSON.stringify(["treat-wounds-immunity"]),
  JSON.stringify(acoes["treat-wounds"]?.cooldowns));

// Regra geral: nenhuma ação declara um cooldown "de outra família".
for (const a of Object.values(acoes)) {
  const emprestada = a.resolution?.action;
  // Apontar para si mesma não é empréstimo (treat-wounds → treat-wounds).
  if (!emprestada || emprestada === a.id || !acoes[emprestada]) continue;
  const alheios = (acoes[emprestada].cooldowns ?? []).filter((c) => (a.cooldowns ?? []).includes(c));
  conferir(`${a.id} não carrega cooldown de ${emprestada}`, alheios.length === 0, alheios.join(", "));
}

// --- 3. toda ação tem label, e requisitos bem formados --------------------

for (const a of Object.values(acoes)) {
  conferir(`${a.id} tem label`, typeof a.label === "string" && a.label.startsWith("TROVADOR-ASSISTANT."));
  for (const r of a.requirements ?? []) {
    const forma = ["when", "anyOf", "allOf"].filter((k) => k in r);
    conferir(`${a.id} → requisito com uma forma só`, forma.length === 1, forma.join("+") || "nenhuma");
    conferir(`${a.id} → requisito tem label`, typeof r.label === "string" && r.label.length > 0);
  }
}

// --- 4. `atende` faz o que promete, com dublê ----------------------------

const adaptador = (ficha) => ({
  getProficiencyRank: () => ficha.medicina ?? "untrained",
  hasFeat: (_a, slug) => (ficha.feats ?? []).includes(slug),
  hasSpell: (_a, slug) => (ficha.magias ?? []).includes(slug),
  hasPhysical: (_a, slug) => (ficha.itens ?? []).includes(slug),
  hasAnyItem: (_a, slug) => (ficha.itens ?? []).includes(slug),
  getRollOptions: () => [],
});
const req = (id) => acoes[id].requirements;
const ok = (id, ficha) => atende(req(id), { origem: {}, adaptador: adaptador(ficha) }).ok;

conferir("Escudo: sem o cantrip → indisponível", ok("shield", {}) === false);
conferir("Escudo: com o cantrip → disponível", ok("shield", { magias: ["shield"] }) === true);
conferir("Medicina de Batalha: sem o feat → indisponível",
  ok("battle-medicine", { itens: ["healers-toolkit"] }) === false);
conferir("Medicina de Batalha: sem o kit → indisponível",
  ok("battle-medicine", { feats: ["battle-medicine"] }) === false);
conferir("Medicina de Batalha: feat + kit → disponível",
  ok("battle-medicine", { feats: ["battle-medicine"], itens: ["healers-toolkit"] }) === true);
conferir("Tratar Ferimentos: untrained → indisponível",
  ok("treat-wounds", { itens: ["healers-toolkit"] }) === false);
conferir("Tratar Ferimentos: treinado sem kit → indisponível",
  ok("treat-wounds", { medicina: "trained" }) === false);
conferir("Tratar Ferimentos: treinado com kit → disponível",
  ok("treat-wounds", { medicina: "trained", itens: ["healers-toolkit"] }) === true);
conferir("Tratar Ferimentos: o substituto do kit também serve (anyOf)",
  ok("treat-wounds", { medicina: "expert", itens: ["marvelous-medicines"] }) === true);
conferir("ação sem requisitos declarados é considerada disponível",
  atende(undefined, { origem: {}, adaptador: adaptador({}) }).ok === true);

console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
