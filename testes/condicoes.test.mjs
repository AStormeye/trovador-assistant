/**
 * Verificação da avaliação de condições do catálogo, fora do Foundry.
 *
 * Existe porque o teste em mesa não conseguia exercitar o Ward Medic: a
 * personagem usada é untrained em Medicine, então "1 alvo" era o resultado
 * correto e o escalonamento nunca era acionado. Isto fecha a lacuna sem
 * depender de uma ficha específica.
 *
 * Rodar:  node testes/condicoes.test.mjs
 */
import { avaliarCondicao, maxAlvos } from "../module/scripts/core/TargetResolver.js";
import { avaliar, aplicarOverrides } from "../module/scripts/core/condicoes.js";

// Dublê de adaptador: proficiência, roll options e feats fixos.
const adaptador = (rank, opcoes = [], feats = []) => ({
  getProficiencyRank: () => rank,
  getRollOptions: () => opcoes,
  hasFeat: (ator, slug) => (ator?.feats ?? feats).includes(slug),
});

const ator = { nome: "dublê" };
let falhas = 0;
const conferir = (descricao, obtido, esperado) => {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log(`${ok ? "ok  " : "FALHA"} ${descricao}${ok ? "" : ` → esperado ${esperado}, obtido ${obtido}`}`);
};

// --- proficiência: vale para o rank exigido OU MELHOR ---------------------
conferir("untrained não satisfaz expert",
  avaliarCondicao("proficiency:medicine:expert", ator, adaptador("untrained")), false);
conferir("trained não satisfaz expert",
  avaliarCondicao("proficiency:medicine:expert", ator, adaptador("trained")), false);
conferir("expert satisfaz expert",
  avaliarCondicao("proficiency:medicine:expert", ator, adaptador("expert")), true);
conferir("master satisfaz expert (rank melhor conta)",
  avaliarCondicao("proficiency:medicine:expert", ator, adaptador("master")), true);
conferir("legendary satisfaz master",
  avaliarCondicao("proficiency:medicine:master", ator, adaptador("legendary")), true);
conferir("expert NÃO satisfaz master",
  avaliarCondicao("proficiency:medicine:master", ator, adaptador("expert")), false);

// --- roll options ---------------------------------------------------------
conferir("roll option presente",
  avaliarCondicao("self:effect:heroism", ator, adaptador("trained", ["self:effect:heroism"])), true);
conferir("roll option ausente",
  avaliarCondicao("self:effect:heroism", ator, adaptador("trained", [])), false);
conferir("condição vazia é falsa",
  avaliarCondicao("", ator, adaptador("legendary")), false);

// --- feats: de quem age e do ALVO -----------------------------------------
// Continual Recovery é feat de quem trata; Godless Healing é feat do paciente.
const comFeat = (slugs) => ({ feats: slugs });
conferir("feat de quem age, presente",
  avaliar("feat:continual-recovery",
    { origem: comFeat(["continual-recovery"]), adaptador: adaptador("expert") }), true);
conferir("feat de quem age, ausente",
  avaliar("feat:continual-recovery",
    { origem: comFeat([]), adaptador: adaptador("expert") }), false);
conferir("feat do ALVO, presente",
  avaliar("target-feat:godless-healing",
    { origem: comFeat([]), alvo: comFeat(["godless-healing"]), adaptador: adaptador("expert") }), true);
conferir("feat do ALVO não é confundido com o de quem age",
  avaliar("target-feat:godless-healing",
    { origem: comFeat(["godless-healing"]), alvo: comFeat([]), adaptador: adaptador("expert") }), false);
conferir("marcador de reação não é avaliado aqui",
  avaliar("reaction:shield-block", { origem: comFeat([]), adaptador: adaptador("expert") }), false);

// --- overrides: o último que casa vence ------------------------------------
const treatWounds = {
  scope: "global", durationSeconds: 3600,
  // CORRIGIDO na 0.8.0. O texto do Continual Recovery é "When you Treat Wounds,
  // your patient becomes immune for only 10 minutes instead of 1 hour": ele
  // encurta a duração e MAIS NADA. Eu tinha implementado como se também
  // tornasse a imunidade específica de quem tratou — e a 0.7.0 passou no teste
  // porque o teste repetia o meu erro. Regra oficial ganha de intuição (R8).
  overrides: [{ when: "feat:continual-recovery", durationSeconds: 600 }],
};
const semFeat = aplicarOverrides(treatWounds, { origem: comFeat([]), adaptador: adaptador("expert") });
conferir("Treat Wounds sem Continual Recovery → global 1 h", [semFeat.scope, semFeat.durationSeconds], ["global", 3600]);
const comCR = aplicarOverrides(treatWounds, { origem: comFeat(["continual-recovery"]), adaptador: adaptador("expert") });
conferir("Treat Wounds com Continual Recovery → CONTINUA global, 10 min",
  [comCR.scope, comCR.durationSeconds], ["global", 600]);

const battleMedicine = {
  scope: "per-origin", durationSeconds: 86400,
  overrides: [{ when: "target-feat:godless-healing", durationSeconds: 3600 }],
};
const bmNormal = aplicarOverrides(battleMedicine, { origem: comFeat([]), alvo: comFeat([]), adaptador: adaptador("expert") });
conferir("Battle Medicine normal → per-origin 1 dia", [bmNormal.scope, bmNormal.durationSeconds], ["per-origin", 86400]);
const bmGodless = aplicarOverrides(battleMedicine, { origem: comFeat([]), alvo: comFeat(["godless-healing"]), adaptador: adaptador("expert") });
conferir("Battle Medicine com Godless Healing no PACIENTE → 1 hora", [bmGodless.scope, bmGodless.durationSeconds], ["per-origin", 3600]);

// --- Ward Medic: a escada 1 / 2 / 4 / 8 -----------------------------------
const wardMedic = {
  maxTargets: { base: 1, scaling: [
    { when: "proficiency:medicine:expert",    value: 2 },
    { when: "proficiency:medicine:master",    value: 4 },
    { when: "proficiency:medicine:legendary", value: 8 },
  ] },
};
conferir("Ward Medic · untrained  → 1", maxAlvos(wardMedic, ator, adaptador("untrained")), 1);
conferir("Ward Medic · trained    → 1", maxAlvos(wardMedic, ator, adaptador("trained")), 1);
conferir("Ward Medic · expert     → 2", maxAlvos(wardMedic, ator, adaptador("expert")), 2);
conferir("Ward Medic · master     → 4", maxAlvos(wardMedic, ator, adaptador("master")), 4);
conferir("Ward Medic · legendary  → 8", maxAlvos(wardMedic, ator, adaptador("legendary")), 8);

// --- spec sem escalonamento não quebra ------------------------------------
conferir("sem maxTargets → 1", maxAlvos({}, ator, adaptador("legendary")), 1);

// --- área sem teto (a emanação de 30 pés do Heal de 3 ações) --------------
// Infinity é de propósito: "todos na área" não é um número grande, é ausência
// de limite. Um número grande apareceria na tela como "até 999 alvos".
conferir("maxTargets.all → sem teto",
  maxAlvos({ maxTargets: { all: true } }, ator, adaptador("untrained")) === Infinity, true);
conferir("maxTargets.all ganha do base",
  maxAlvos({ maxTargets: { all: true, base: 1 } }, ator, adaptador("untrained")) === Infinity, true);

console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
