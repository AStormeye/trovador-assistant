/**
 * MODO EXPLORAÇÃO — o grupo age pelo token do grupo.
 *
 * Pedido do Will depois do teste de jogo: em exploração o Pathfinder recolhe os
 * tokens individuais e põe um do grupo no mapa regional, e o painel morria em
 * "este personagem não tem token na cena" — justo quando o Tratar Ferimentos é
 * mais usado. A decisão: quem cabe no mesmo token está adjacente.
 *
 * O que este arquivo protege: **dispensar a geometria não pode dispensar a
 * regra.** É a tentação óbvia de um atalho desses — "estão todos juntos, então
 * pode tudo" — e seria errado. Imunidade, disposição e natureza do alvo
 * continuam valendo inteiras em exploração; só a distância deixa de existir.
 *
 * Rodar:  node testes/exploracao.test.mjs
 */

// O TargetResolver fala com o Foundry em dois pontos (ordenação por idioma e
// i18n dos motivos). Um esboço mínimo basta, e mantém o teste fora do Foundry.
globalThis.game = {
  i18n: { lang: "pt-BR", localize: (k) => k, format: (k) => k },
  settings: { get: () => true },
  modules: { get: () => null },
};

const { resolverNaParty, STATUS } = await import("../module/scripts/core/TargetResolver.js");

let falhas = 0;
const ok = (descricao, condicao, detalhe = null) => {
  if (!condicao) falhas++;
  console.log(`${condicao ? "ok  " : "FALHA"} ${descricao}${condicao || !detalhe ? "" : ` → ${detalhe}`}`);
};

const ator = (nome, extra = {}) => ({ name: nome, id: nome, uuid: `Actor.${nome}`, img: "", ...extra });

const curandeira = ator("Rih'la");
const ferido     = ator("Padrinho");
const outro      = ator("Dédalo");
const mortoVivo  = ator("Esqueleto");
const membros    = [curandeira, ferido, outro, mortoVivo];

/** Dublê de adaptador: todo mundo aliado e disposto, salvo quando dito. */
const adaptador = (extra = {}) => ({
  isAlly: (a, b) => a !== b,
  isWilling: () => true,
  isHealedBy: (a, tipo) => (a === mortoVivo ? tipo === "void" : tipo === "vitality"),
  tokensOf: () => [],
  checkApplicability: () => null,
  getProficiencyRank: () => "trained",
  getRollOptions: () => [],
  ...extra,
});

// --- o básico ---------------------------------------------------------------
let r = resolverNaParty(curandeira, membros, { allyOnly: true, allowSelf: true }, { adapter: adaptador() });
ok("todos os membros entram na lista", r.candidatos.length === 4, `${r.candidatos.length}`);
ok("a distância é zero para todos", r.candidatos.every((c) => c.distance === 0));
ok("todos vêm marcados como vindos do grupo", r.candidatos.every((c) => c.naParty === true));
ok("o resultado se declara exploração", r.exploracao === true);
ok("alcance é irrelevante e vem zero", r.alcance === 0);
ok("quem age aparece marcado como si mesmo",
  r.candidatos.filter((c) => c.isSelf).map((c) => c.name).join() === "Rih'la");

// --- a regra continua valendo -----------------------------------------------
// ESTE é o bloco que importa. Dispensar a distância não dispensa a imunidade.
r = resolverNaParty(curandeira, membros, { allyOnly: true }, {
  adapter: adaptador({
    checkApplicability: (alvo) => alvo === ferido
      ? { status: STATUS.IMUNE, detalhe: "imune até 14:20", endsAt: 1 } : null,
  }),
  spec: { id: "treat-wounds", cooldowns: ["treat-wounds-immunity"] },
});
const bloqueado = r.candidatos.find((c) => c.name === "Padrinho");
ok("imunidade continua bloqueando em exploração", bloqueado?.status === STATUS.IMUNE);
ok("…e o motivo aparece", bloqueado?.reason === "imune até 14:20");
ok("…e ele NÃO entra nos elegíveis", !r.elegiveis.includes(bloqueado));

r = resolverNaParty(curandeira, membros, { allyOnly: true, requiresWilling: true }, {
  adapter: adaptador({ isWilling: (a, b) => b !== outro }),
});
ok("indisposto continua indisposto",
  r.candidatos.find((c) => c.name === "Dédalo")?.status === STATUS.INDISPOSTO);

// A natureza do alvo também: curar com vitalidade FERE o morto-vivo, e isso
// não muda por estarem viajando no mesmo token.
r = resolverNaParty(curandeira, membros, { allyOnly: true, healingType: "vitality" }, { adapter: adaptador() });
ok("Curar continua ferindo quem tem void healing",
  r.candidatos.find((c) => c.name === "Esqueleto")?.status === STATUS.PREJUDICIAL);
r = resolverNaParty(curandeira, membros, { allyOnly: true, healingType: "void" }, { adapter: adaptador() });
ok("…e Ferir continua curando-o",
  r.candidatos.find((c) => c.name === "Esqueleto")?.status === STATUS.ELEGIVEL);

// --- recortes de alvo -------------------------------------------------------
r = resolverNaParty(curandeira, membros, { allyOnly: true, allowSelf: false }, { adapter: adaptador() });
ok("allowSelf:false tira quem age", !r.candidatos.some((c) => c.isSelf));

r = resolverNaParty(curandeira, membros, { rangeType: "self", allowSelf: true }, { adapter: adaptador() });
ok("alcance self deixa só quem age",
  r.candidatos.length === 1 && r.candidatos[0].isSelf);

// Uma manobra de combate não tem alvo dentro da própria party. Lista vazia é a
// resposta certa — melhor que oferecer o companheiro como vítima de um Empurrão.
r = resolverNaParty(curandeira, membros, { enemyOnly: true, allowSelf: false }, { adapter: adaptador() });
ok("manobra ofensiva não lista companheiros", r.candidatos.length === 0);

// --- teto de alvos ----------------------------------------------------------
// O Ward Medic sobe o teto por proficiência, e isso não pode se perder em
// exploração — é justamente ali que se trata o grupo todo depois da pousada.
const teto = { base: 1, scaling: [{ when: "proficiency:medicine:expert", value: 4 }] };
r = resolverNaParty(curandeira, membros, { allyOnly: true, maxTargets: teto },
  { adapter: adaptador({ getProficiencyRank: () => "expert" }) });
ok("o escalonamento de alvos vale em exploração", r.maxAlvos === 4, `${r.maxAlvos}`);
r = resolverNaParty(curandeira, membros, { allyOnly: true, maxTargets: teto },
  { adapter: adaptador({ getProficiencyRank: () => "trained" }) });
ok("…e quem não tem a proficiência fica no teto base", r.maxAlvos === 1, `${r.maxAlvos}`);

// --- robustez ---------------------------------------------------------------
r = resolverNaParty(curandeira, [], { allyOnly: true }, { adapter: adaptador() });
ok("party vazia devolve lista vazia, sem explodir", r.candidatos.length === 0);
r = resolverNaParty(curandeira, [null, undefined, ferido], { allyOnly: true }, { adapter: adaptador() });
ok("membros nulos são ignorados", r.candidatos.length === 1);

let explodiu = false;
try { resolverNaParty(null, membros, {}, { adapter: adaptador() }); } catch { explodiu = true; }
ok("sem ator de origem, erro claro em vez de lista errada", explodiu);

console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
