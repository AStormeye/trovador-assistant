/**
 * SANIDADE — conferências estáticas sobre o próprio código-fonte.
 *
 * Este arquivo nasceu de um defeito que custou uma sessão de jogo inteira, e
 * ele existe para que essa CLASSE de defeito não volte.
 *
 * O que aconteceu: eu registrei um embrulho no libWrapper passando
 * `${classe.name}.prototype.applyDamage`. O libWrapper resolve o caminho a
 * partir do escopo GLOBAL, e `ActorPF2e` não é global — pior, o pacote do
 * Pathfinder é minificado, então `classe.name` nem era "ActorPF2e", era uma
 * letra. O registro levantou erro, o erro subiu pelo `activate()` inteiro, e
 * TUDO que vinha depois dele não aconteceu — inclusive o bloqueio de
 * imunidades. A mesa jogou uma sessão com as imunidades sem bloquear nada, e o
 * único sinal foi uma linha de erro perdida em duzentas de log.
 *
 * Nenhum teste de comportamento pegaria isso: o código estava sintaticamente
 * perfeito e os testes de unidade passavam. O que pega é olhar o TEXTO do
 * fonte procurando padrões que só dão errado em runtime.
 *
 * Rodar:  node testes/sanidade.test.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// `fileURLToPath` e não `.pathname`: o caminho deste projeto tem espaços e
// acentos, e o `.pathname` de uma URL os devolve percent-encoded.
const RAIZ = fileURLToPath(new URL("../module/scripts/", import.meta.url));

const arquivos = [];
(function varrer(dir) {
  for (const nome of fs.readdirSync(dir)) {
    const completo = path.join(dir, nome);
    if (fs.statSync(completo).isDirectory()) varrer(completo);
    else if (nome.endsWith(".js")) arquivos.push(completo);
  }
})(RAIZ);

const fontes = Object.fromEntries(arquivos.map((f) => [path.relative(RAIZ, f), fs.readFileSync(f, "utf8")]));
const tudo = Object.values(fontes).join("\n");

let falhas = 0;
const ok = (descricao, condicao, detalhe = null) => {
  if (!condicao) falhas++;
  console.log(`${condicao ? "ok  " : "FALHA"} ${descricao}${condicao || !detalhe ? "" : ` → ${detalhe}`}`);
};

console.log(`(${arquivos.length} arquivos de código)\n`);

// --- 1. o caminho do libWrapper tem de ser GLOBAL --------------------------
// Foi o defeito exato. O libWrapper resolve a partir do escopo global; um nome
// de classe importada, ou pior, um `.name` de classe minificada, não resolve.
const RAIZES_GLOBAIS = ["CONFIG.", "game.", "foundry.", "ui.", "canvas."];
const registros = [];
for (const [arquivo, texto] of Object.entries(fontes)) {
  for (const m of texto.matchAll(/libWrapper\.register\s*\(\s*[^,]+,\s*([^,]+),/g)) {
    registros.push({ arquivo, alvo: m[1].trim() });
  }
}
for (const r of registros) {
  const literal = /^["'`]/.test(r.alvo);
  const global = RAIZES_GLOBAIS.some((raiz) => r.alvo.includes(raiz));
  ok(`libWrapper em ${r.arquivo}: caminho global e literal`, literal && global, r.alvo);
  ok(`…e sem interpolação de nome de classe (minificação quebra isso)`,
    !r.alvo.includes("${") || global, r.alvo);
}
if (!registros.length) console.log("nota  nenhum registro de libWrapper no fonte");

// --- 2. sintaxe de apagamento de flag --------------------------------------
// `"-=chave": null` funcionou por anos, cospe aviso de depreciação a cada
// escrita no Foundry 14 e some na 15. O console do Will encheu deles.
for (const [arquivo, texto] of Object.entries(fontes)) {
  const semComentario = texto.replace(/^\s*(\/\/|\*).*$/gm, "");
  ok(`${arquivo}: sem "-=" legado para apagar flag`,
    !/\[[^\]]*\.-=|["']-=/.test(semComentario));
}

// --- 3. todo handler de socket usado é registrado --------------------------
// O "handler X não registrado" que apareceu no log era CONSEQUÊNCIA do defeito
// acima, mas o descasamento entre quem chama e quem registra é um erro por
// direito próprio — e é invisível até alguém apertar o botão.
// O próprio SocketBridge fica de fora: lá dentro `executeAsGM("dispatch", ...)`
// é a chamada do SOCKETLIB, o transporte, e não um handler nosso. Incluí-lo
// faria o teste acusar um handler que nunca deveria existir.
const chamadores = Object.entries(fontes)
  .filter(([arquivo]) => arquivo !== "core/SocketBridge.js")
  .map(([, texto]) => texto).join("\n");
const usados = new Set([...chamadores.matchAll(/executeAsGM\(\s*["']([^"']+)["']/g)].map((m) => m[1]));
const registrados = new Set([...tudo.matchAll(/SocketBridge\.register\(\s*["']([^"']+)["']/g)].map((m) => m[1]));
for (const nome of [...usados].sort()) {
  ok(`socket "${nome}" é registrado em algum lugar`, registrados.has(nome));
}
// E o contrário: handler registrado que ninguém chama é peso morto, não defeito.
const orfaos = [...registrados].filter((n) => !usados.has(n));
if (orfaos.length) console.log(`nota  handlers registrados e nunca chamados: ${orfaos.join(", ")}`);

// --- 4. o arranque tem de isolar as etapas ---------------------------------
// A lição estrutural: um módulo com oito subsistemas independentes não pode
// deixar um deles derrubar os outros sete.
const adaptador = fontes["adapters/pf2e/PF2eAdapter.js"] ?? "";
const arranque = /activate\(\)\s*\{[\s\S]*?\n  \}/.exec(adaptador)?.[0] ?? "";
ok("activate() existe", !!arranque);
ok("activate() isola cada etapa num try", /try\s*\{/.test(arranque),
  "sem try, uma peça que caia leva as outras junto — foi o que aconteceu");
ok("…e AVISA quando alguma cai", /log\.error/.test(arranque),
  "falhar em silêncio é como a sessão inteira passou sem bloqueio de imunidade");

// --- 5. chaves de i18n usadas existem nos dois idiomas ---------------------
// (O i18n.test.mjs já cobre as do catálogo; aqui vão as de código novo.)
const ler = (p) => JSON.parse(fs.readFileSync(fileURLToPath(new URL(p, import.meta.url)), "utf8"))["TROVADOR-ASSISTANT"];
const ptBR = ler("../module/lang/pt-BR.json");
const en = ler("../module/lang/en.json");
const existe = (raiz, chave) => {
  let no = raiz;
  for (const p of chave.split(".")) {
    if (no == null || typeof no !== "object" || !(p in no)) return false;
    no = no[p];
  }
  return typeof no === "string";
};
const chaves = new Set([...tudo.matchAll(/\bt\(\s*["']([A-Z][\w.]+)["']/g)].map((m) => m[1]));
const faltando = [...chaves].filter((c) => !existe(ptBR, c) || !existe(en, c));
ok(`as ${chaves.size} chaves de i18n do código existem nos dois idiomas`,
  faltando.length === 0, faltando.join(", "));

// ── 8. toda arte declarada existe mesmo no pacote ──────────────────────────
//
// Esta é a verificação que o `auditarIcones` do `ready` faz em produção, feita
// aqui antes de sair daqui. O modo de falhar é traiçoeiro: um caminho errado
// não quebra nada — o efeito só aparece com o ícone genérico, ou, no caso da
// marca, o botão fica INVISÍVEL, porque uma máscara que não carrega não pinta
// coisa nenhuma. Ninguém percebe até alguém procurar um botão que sumiu.
{
  const raiz = fileURLToPath(new URL("../module/", import.meta.url));
  const declarados = new Set();

  const recargas = JSON.parse(fs.readFileSync(raiz + "data/cooldowns.json", "utf8"));
  for (const [id, d] of Object.entries(recargas)) {
    if (!id.startsWith("_") && typeof d?.img === "string") declarados.add(d.img);
  }
  const manifesto = JSON.parse(fs.readFileSync(raiz + "module.json", "utf8"));
  for (const m of manifesto.media ?? []) declarados.add(m.url);
  for (const f of ["scripts/adapters/pf2e/mounted.js"]) {
    const src = fs.readFileSync(raiz + f, "utf8");
    for (const m of src.matchAll(/"(modules\/trovador-assistant\/[^"]+)"/g)) declarados.add(m[1]);
  }
  const css = fs.readFileSync(raiz + "styles/trovador-assistant.css", "utf8");
  for (const m of css.matchAll(/url\("\.\.\/(assets\/[^"]+)"\)/g)) {
    declarados.add("modules/trovador-assistant/" + m[1]);
  }

  ok("há arte declarada para conferir", declarados.size > 0, `${declarados.size} caminho(s)`);
  for (const caminho of [...declarados].sort()) {
    const relativo = caminho.replace("modules/trovador-assistant/", "");
    ok(`existe: ${relativo}`, fs.existsSync(raiz + relativo));
  }
}

// ── 9. o que o jogador pode saber, e em que ordem ─────────────────────────
//
// `checkApplicability` tem duas metades com regras de visibilidade OPOSTAS, e
// a fronteira entre elas é uma linha só — `if (!game.user?.isGM) return null`.
//
// Antes dela: coisas que o PERSONAGEM sabe. A recarga (ele lembra que acabou de
// tratar aquele ferido) e o TAMANHO (ele olha para a Bulette e vê que ela é
// gigante). Depois dela: a imunidade da criatura, que ninguém tem como saber
// sem tentar — e perder a ação tentando é o jogo acontecendo.
//
// Na 1.4.5 o bloco de tamanho escorregou para DEPOIS do portão e o jogador
// parou de ver "grande demais". Não quebrou nada, não apareceu no log: só some.
// Este teste existe porque essa é a forma do defeito aqui.
{
  const fonte = fs.readFileSync(
    fileURLToPath(new URL("../module/scripts/adapters/pf2e/PF2eAdapter.js", import.meta.url)), "utf8");
  const corpo = fonte.slice(fonte.indexOf("checkApplicability(alvoAtor"));
  const fim = corpo.indexOf("\n  }");
  const f = corpo.slice(0, fim);

  const onde = (agulha) => f.indexOf(agulha);
  const portao = onde("!game.user?.isGM");
  ok("o portão do Mestre existe em checkApplicability", portao > 0);
  ok("as recargas são avaliadas ANTES do portão (o personagem sabe delas)",
    onde("spec?.cooldowns") > 0 && onde("spec?.cooldowns") < portao);
  ok("o TAMANHO é avaliado antes do portão (o personagem vê o tamanho do alvo)",
    onde("limiteDeTamanho") > 0 && onde("limiteDeTamanho") < portao);
  ok("a imunidade por traço fica DEPOIS do portão (o personagem não sabe dela)",
    onde("imuneAosTracos") > portao);
  ok("a imunidade por efeito fica depois do portão",
    onde("spec?.effectUuid") > portao);
  ok("as imunidades da criatura não bloqueiam o alvo",
    (f.slice(portao).match(/bloqueia: false/g) ?? []).length === 2);
  ok("o tamanho, esse, BLOQUEIA",
    !f.slice(onde("limiteDeTamanho"), portao).includes("bloqueia: false"));
}

// ── 10. a interceptação do clique direito não pode depender do painel ─────
//
// Mesa de 28/10: o PF2e 8.6.1 passou a desenhar o painel de efeitos num
// elemento novo (`#pf2e-effects-panel`) e deixou o antigo (`#effects-panel`)
// no lugar, vazio. Nosso ouvinte, que se prendia à raiz entregue pelo gancho
// `renderEffectsPanel`, ficou preso ao elemento velho. Nada quebrou e nada
// apareceu no log — a interceptação apenas parou de acontecer, e o clique
// direito voltou a apagar a imunidade direto.
//
// A forma que não tem esse modo de falhar é uma só: ouvir no DOCUMENTO, em
// captura. Aí a escuta chega antes de qualquer descendente por regra do DOM,
// e deixa de importar onde o sistema desenha o painel.
{
  const fonte = fs.readFileSync(
    fileURLToPath(new URL("../module/scripts/apps/entrypoints.js", import.meta.url)), "utf8");

  ok("o clique direito é ouvido no documento, não numa raiz de painel",
    /document\.addEventListener\(\s*["']contextmenu["']/.test(fonte));
  // O `true` final é o que põe a escuta em captura. Recorto do
  // `addEventListener` até o fecho dele para não depender do tamanho do corpo.
  const escuta = fonte.slice(fonte.indexOf('document.addEventListener("contextmenu"'));
  ok("…e em captura", /\},\s*true\s*\);/.test(escuta.slice(0, escuta.indexOf("\n}"))));
  // Só o gancho importa; a palavra pode (e deve) seguir no comentário que
  // explica por que ele saiu.
  ok("não sobrou gancho de render do painel de efeitos",
    !/Hooks\.on\(\s*\[?\s*["']renderEffectsPanel/.test(fonte)
    && !/"renderEffectsPanel"/.test(fonte.replace(/\/\/[^\n]*/g, "")));

  // Cancelar tem de poder cancelar. O pop-up só aparece quando a exclusão foi
  // barrada; com uma entrada só não há o que desempatar e o efeito segue o
  // caminho normal de qualquer efeito do Pathfinder.
  ok("grupo de uma entrada não abre o pop-up",
    /entradas\?\.length \?\? 0\) < 2\)\s*return/.test(fonte));
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
