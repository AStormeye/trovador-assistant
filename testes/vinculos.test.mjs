/**
 * VÍNCULOS — quem é familiar, companheiro ou montaria de quem.
 *
 * O Foundry e o Pathfinder não guardam essa relação em lugar nenhum (o campo
 * `master` existe só no ator do tipo `familiar`, e companheiro animal não é
 * um). Então o vínculo é inteiramente nosso, e o que este teste protege é a
 * disciplina que ele exige:
 *
 *   - **um ator, um papel.** Marcar de novo TROCA, nunca duplica. Dois papéis
 *     para o mesmo bicho fariam o botão Montar e o botão Apoiar discordarem
 *     sobre quem é quem.
 *   - **a migração da 1.3.1 não perde nada.** Quem já tinha um companheiro
 *     marcado na flag antiga continua com ele.
 *   - **ficha apagada não some da lista**, fica órfã e visível, para a pessoa
 *     limpar — em vez de sumir e deixar o painel mudo.
 *
 * Rodar:  node testes/vinculos.test.mjs
 */
globalThis.game = {
  i18n: { lang: "pt-BR", localize: (k) => k, format: (k) => k },
  settings: { get: () => true },
  modules: { get: () => null },
  actors: [],
};

// O mundo de mentira: `fromUuidSync` resolve o que estiver aqui.
const MUNDO = new Map();
globalThis.fromUuidSync = (uuid) => MUNDO.get(uuid) ?? null;

const { vinculosDe, vincular, desvincular, vinculoComPapel, donoDe, PAPEIS } =
  await import("../module/scripts/adapters/pf2e/bonds.js");

let falhas = 0;
const ok = (descricao, condicao, detalhe = null) => {
  if (!condicao) falhas++;
  console.log(`${condicao ? "ok  " : "FALHA"} ${descricao}${condicao || !detalhe ? "" : ` → ${detalhe}`}`);
};

/** Ficha de mentira que grava flags como o Foundry grava: por caminho. */
const ficha = (nome, flags = {}) => {
  const a = {
    name: nome, uuid: `Actor.${nome}`, id: nome, type: "character",
    flags: { "trovador-assistant": { ...flags } },
    async update(mudancas) {
      for (const [caminho, valor] of Object.entries(mudancas)) {
        const partes = caminho.split(".");
        const chave = partes.pop();
        let no = this;
        for (const p of partes) no = (no[p] ??= {});
        if (chave.startsWith("-=")) delete no[chave.slice(2)];
        else no[chave] = valor;
      }
    },
  };
  MUNDO.set(a.uuid, a);
  return a;
};

const heroi = ficha("Rih'la");
const cavalo = ficha("Rocinante");
const coruja = ficha("Fblthp");

// --- vincular ---------------------------------------------------------------
await vincular(heroi, cavalo, "mount");
await vincular(heroi, coruja, "familiar");
let v = vinculosDe(heroi);
ok("dois vínculos gravados", v.length === 2, `${v.length}`);
ok("o papel de montaria ficou certo", v.find((x) => x.nome === "Rocinante")?.papel === "mount");
ok("o papel de familiar ficou certo", v.find((x) => x.nome === "Fblthp")?.papel === "familiar");
ok("o ator é resolvido a partir do uuid", v[0].ator === cavalo || v[1].ator === cavalo);

// UM ATOR, UM PAPEL. Se marcar de novo duplicasse, o botão Montar e o botão
// Apoiar poderiam discordar sobre quem é o bicho.
await vincular(heroi, cavalo, "companion");
v = vinculosDe(heroi);
ok("remarcar TROCA o papel, não duplica", v.length === 2, `${v.length} vínculos`);
ok("…e o papel novo é o que vale",
  v.find((x) => x.nome === "Rocinante")?.papel === "companion");

// --- buscar por papel -------------------------------------------------------
await vincular(heroi, cavalo, "mount");
ok("acha pelo papel", vinculoComPapel(heroi, "mount")?.ator === cavalo);
ok("aceita vários papéis (montaria serve de companheiro)",
  vinculoComPapel(heroi, "companion", "mount")?.ator === cavalo);
ok("papel que ninguém tem devolve null", vinculoComPapel(heroi, "minion") === null);

// --- desvincular ------------------------------------------------------------
await desvincular(heroi, coruja);
ok("desvincular remove só aquele", vinculosDe(heroi).length === 1);
ok("…e o que sobrou é o certo", vinculosDe(heroi)[0].nome === "Rocinante");
await desvincular(heroi, "Actor.NãoExiste");
ok("desvincular quem não está vinculado não quebra nada", vinculosDe(heroi).length === 1);

// --- o caminho inverso ------------------------------------------------------
game.actors = [heroi, cavalo, coruja];
ok("acha o dono a partir do bicho", donoDe(cavalo)?.ator === heroi);
ok("…com o papel junto", donoDe(cavalo)?.papel === "mount");
ok("bicho sem dono devolve null", donoDe(coruja) === null);
ok("um ator não é dono de si mesmo", donoDe(heroi) === null);

// --- migração da flag antiga ------------------------------------------------
// Quem marcou um companheiro na 1.3.1 não pode perdê-lo ao atualizar.
const veterano = ficha("Sylveth", { companheiro: "Actor.Rocinante" });
const migrado = vinculosDe(veterano);
ok("a flag antiga vira um vínculo", migrado.length === 1);
ok("…com papel de companheiro", migrado[0].papel === "companion");
ok("…apontando para a ficha certa", migrado[0].ator === cavalo);

// --- ficha apagada ----------------------------------------------------------
// Some do mundo, mas não da lista: a pessoa precisa VER o que sobrou para
// limpar. Sumir em silêncio deixaria o painel mudo sem explicar por quê.
const fantasma = ficha("Fantasma");
await vincular(heroi, fantasma, "minion");
MUNDO.delete(fantasma.uuid);
const comOrfao = vinculosDe(heroi);
ok("o vínculo órfão continua na lista", comOrfao.length === 2);
ok("…marcado como órfão", comOrfao.find((x) => x.uuid === "Actor.Fantasma")?.orfao === true);
ok("…guardando o nome de quando existia",
  comOrfao.find((x) => x.uuid === "Actor.Fantasma")?.nome === "Fantasma");
ok("órfão NÃO é devolvido na busca por papel", vinculoComPapel(heroi, "minion") === null);

// --- robustez ---------------------------------------------------------------
ok("ator nulo devolve lista vazia", vinculosDe(null).length === 0);
ok("não dá para vincular alguém a si mesmo", (await vincular(heroi, heroi, "mount")) === null);
ok("vincular com ator nulo não quebra", (await vincular(heroi, null, "mount")) === null);
ok("todo papel do seletor é conhecido",
  PAPEIS.every((p) => typeof p === "string" && p.length > 0));

console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
