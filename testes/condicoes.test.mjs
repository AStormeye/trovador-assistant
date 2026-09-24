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

// Dublê de adaptador: responde proficiência e roll options fixas.
const adaptador = (rank, opcoes = []) => ({
  getProficiencyRank: () => rank,
  getRollOptions: () => opcoes,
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
  avaliarCondicao("feat:continual-recovery", ator, adaptador("trained", ["feat:continual-recovery"])), true);
conferir("roll option ausente",
  avaliarCondicao("feat:continual-recovery", ator, adaptador("trained", [])), false);
conferir("condição vazia é falsa",
  avaliarCondicao("", ator, adaptador("legendary")), false);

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

console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
