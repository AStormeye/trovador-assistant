/**
 * Paridade de tradução e chaves órfãs, fora do Foundry.
 *
 * Existe porque este é o tipo de defeito que o teste em mesa NÃO pega: uma
 * chave faltando não quebra nada, o Foundry só imprime a chave crua na tela —
 * e quem testa em português nunca vê o que falta em inglês. A decisão D9 (pt-BR
 * e en, paridade) só é verificável assim.
 *
 * Confere três coisas:
 *   1. pt-BR e en têm exatamente o mesmo conjunto de chaves;
 *   2. toda chave usada no código (`t("X")`) e nos dados (`"TROVADOR-ASSISTANT.X"`)
 *      existe nos dois arquivos;
 *   3. os placeholders de uma chave ({nome}, {ate}...) são os mesmos nos dois.
 *
 * Rodar:  node testes/i18n.test.mjs
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const PREFIXO = "TROVADOR-ASSISTANT.";

let falhas = 0;
const conferir = (descricao, ok, detalhe = "") => {
  if (!ok) falhas++;
  console.log(`${ok ? "ok  " : "FALHA"} ${descricao}${ok || !detalhe ? "" : ` → ${detalhe}`}`);
};

// --- carregar os dois idiomas --------------------------------------------

const ler = (arq) => JSON.parse(readFileSync(join(raiz, "module/lang", arq), "utf8"));
const idiomas = { "pt-BR": ler("pt-BR.json"), en: ler("en.json") };

/** Achata {A:{B:"x"}} em {"A.B":"x"}. */
function achatar(obj, prefixo = "", saida = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const chave = prefixo ? `${prefixo}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) achatar(v, chave, saida);
    else saida[chave] = String(v);
  }
  return saida;
}

const plano = Object.fromEntries(
  Object.entries(idiomas).map(([lang, d]) => [lang, achatar(d["TROVADOR-ASSISTANT"] ?? {})]));

// --- 1. paridade ----------------------------------------------------------

const chavesPt = new Set(Object.keys(plano["pt-BR"]));
const chavesEn = new Set(Object.keys(plano.en));
const soPt = [...chavesPt].filter((k) => !chavesEn.has(k));
const soEn = [...chavesEn].filter((k) => !chavesPt.has(k));

conferir(`paridade pt-BR → en (${chavesPt.size} chaves)`, soPt.length === 0, soPt.join(", "));
conferir(`paridade en → pt-BR (${chavesEn.size} chaves)`, soEn.length === 0, soEn.join(", "));

// --- 2. chaves usadas existem --------------------------------------------

function arquivos(dir, extensoes, saida = []) {
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) arquivos(caminho, extensoes, saida);
    else if (extensoes.some((e) => nome.endsWith(e))) saida.push(caminho);
  }
  return saida;
}

const usadas = new Map(); // chave → arquivo onde apareceu

// `t("Assist.Title")` no código: o helper já põe o prefixo.
for (const arq of arquivos(join(raiz, "module/scripts"), [".js"])) {
  const texto = readFileSync(arq, "utf8");
  for (const m of texto.matchAll(/\bt\(\s*["'`]([A-Za-z0-9_.\-]+)["'`]/g)) {
    if (!usadas.has(m[1])) usadas.set(m[1], arq);
  }
  // Chaves completas escritas à mão (window.title, registerMenu, etc.).
  for (const m of texto.matchAll(/["'`]TROVADOR-ASSISTANT\.([A-Za-z0-9_.\-]+)["'`]/g)) {
    if (!usadas.has(m[1])) usadas.set(m[1], arq);
  }
}

// Chaves declaradas nos DADOS (catálogo e cooldowns): é o caso que mais escapa,
// porque nenhum editor as vê como texto de código.
for (const arq of arquivos(join(raiz, "module/data"), [".json"])) {
  // Arquivos com "_" na frente são modelo e índice — não são dados vivos, e as
  // chaves de exemplo neles não existem (nem devem existir) nos idiomas.
  if (arq.split(/[\\/]/).pop().startsWith("_")) continue;
  for (const m of readFileSync(arq, "utf8").matchAll(/"TROVADOR-ASSISTANT\.([A-Za-z0-9_.\-]+)"/g)) {
    if (!usadas.has(m[1])) usadas.set(m[1], arq);
  }
}

// Settings: o registrador monta "Settings.<chave>.Name" e ".Hint".
const settings = readFileSync(join(raiz, "module/scripts/core/constants.js"), "utf8");
for (const m of settings.matchAll(/^\s+[A-Z_]+:\s*"([a-zA-Z]+)",/gm)) {
  const chave = m[1];
  if (["pendingQueue", "catalogOverrides", "foodExtra"].includes(chave)) continue; // estado interno, sem UI
  for (const sufixo of ["Name", "Hint"]) usadas.set(`Settings.${chave}.${sufixo}`, "constants.js");
}

const faltando = { "pt-BR": [], en: [] };
for (const [chave] of usadas) {
  for (const lang of Object.keys(plano)) {
    if (!(chave in plano[lang])) faltando[lang].push(chave);
  }
}
conferir(`chaves usadas presentes em pt-BR (${usadas.size} usadas)`,
  faltando["pt-BR"].length === 0, faltando["pt-BR"].join(", "));
conferir("chaves usadas presentes em en",
  faltando.en.length === 0, faltando.en.join(", "));

// --- 3. placeholders iguais nos dois idiomas ------------------------------

const marcadores = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
const divergentes = [...chavesPt]
  .filter((k) => chavesEn.has(k))
  .filter((k) => marcadores(plano["pt-BR"][k]) !== marcadores(plano.en[k]));
conferir("placeholders iguais nos dois idiomas", divergentes.length === 0, divergentes.join(", "));

console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
