/**
 * Quem é curado e quem é ferido — a regra que o Heal e o Harm compartilham,
 * conferida fora do Foundry.
 *
 * Existe porque este é o pedaço do módulo mais fácil de quebrar sem ninguém
 * perceber: o sinal errado não dá erro, não aparece no console e não impede
 * nada — só tira pontos de vida de quem devia ganhar. Em mesa, isso vira uma
 * morte que ninguém entende.
 *
 * A regra do Pathfinder: vitality (Heal) cura os vivos e fere quem tem void
 * healing; void (Harm) faz o contrário. Quem responde é sempre o sistema, pelo
 * `isAffectedBy` — um dhampir é VIVO e mesmo assim é curado por void, então
 * qualquer lista de traits nossa erraria.
 *
 * Rodar:  node testes/cura.test.mjs
 */
import { direcaoDaEnergia, podeCurar } from "../module/scripts/adapters/pf2e/healing.js";

/**
 * Dublê de ator com a semântica exata do `isAffectedBy` do PF2e
 * (actor/base.ts:333): "este tipo de energia FERE esta criatura?".
 *   vitality → fere quem tem negative healing
 *   void     → fere quem NÃO tem
 */
const criatura = (nome, negativeHealing) => ({
  name: nome,
  isAffectedBy: (tipo) => (tipo === "vitality" ? negativeHealing : !negativeHealing),
});

const vivo    = criatura("humana viva", false);
const morto   = criatura("esqueleto", true);
const dhampir = criatura("dhampir", true);   // vivo na ficha, void healing na mecânica

let falhas = 0;
const conferir = (descricao, obtido, esperado) => {
  const ok = obtido === esperado;
  if (!ok) falhas++;
  console.log(`${ok ? "ok  " : "FALHA"} ${descricao}${ok ? "" : ` → esperado ${esperado}, obtido ${obtido}`}`);
};

// --- Heal (vitality) ------------------------------------------------------
conferir("Heal cura quem é vivo",            direcaoDaEnergia(vivo, "vitality"),    "cura");
conferir("Heal fere o morto-vivo",           direcaoDaEnergia(morto, "vitality"),   "dano");
conferir("Heal fere o dhampir",              direcaoDaEnergia(dhampir, "vitality"), "dano");

// --- Harm (void) ----------------------------------------------------------
conferir("Harm fere quem é vivo",            direcaoDaEnergia(vivo, "void"),        "dano");
conferir("Harm cura o morto-vivo",           direcaoDaEnergia(morto, "void"),       "cura");
conferir("Harm cura o dhampir",              direcaoDaEnergia(dhampir, "void"),     "cura");

// --- sem energia declarada: Tratar Ferimentos, Medicina de Batalha --------
conferir("sem tipo de energia, é sempre cura", direcaoDaEnergia(vivo, null),  "cura");
conferir("…inclusive num morto-vivo",          direcaoDaEnergia(morto, null), "cura");

// --- tolerância a um ator que não sabe responder --------------------------
// Não pode explodir no meio de uma resolução: cai no caso comum de cada energia.
conferir("ator sem isAffectedBy: vitality cai em cura", direcaoDaEnergia({}, "vitality"), "cura");
conferir("ator sem isAffectedBy: void cai em dano",     direcaoDaEnergia({}, "void"),     "dano");

// --- quem deixa bilhete de cura ------------------------------------------
// A porta de entrada. Se ela abrir demais, o card de cura do Tratar Ferimentos
// (que não declara origem) é engolido por um bilhete do Escudo e os PV vão para
// o alvo errado.
conferir("Heal deixa bilhete (tem healingType)",
  podeCurar({ targeting: { healingType: "vitality" } }), true);
conferir("Tratar Ferimentos deixa bilhete (heals: true)",
  podeCurar({ heals: true }), true);
conferir("Escudo NÃO deixa bilhete",
  podeCurar({ targeting: { rangeType: "self" } }), false);
conferir("ação sem nada declarado NÃO deixa bilhete", podeCurar({}), false);
conferir("spec nulo não explode", podeCurar(null), false);

console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
