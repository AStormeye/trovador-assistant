/**
 * Integração com o `pf2e-animal-companions`.
 *
 * Este teste existe porque a integração é **acoplada à forma dos dados de um
 * módulo de terceiros sem API versionada**. Não há função para chamar, não há
 * hook para ouvir, não há socket: o módulo inteiro tem 1.580 bytes de código e
 * serve para mostrar um aviso de migração. Tudo que o Trovador faz ali é ler
 * item e escrever efeito.
 *
 * Os dublês abaixo reproduzem as IRREGULARIDADES REAIS dos dados daquele
 * módulo, não um caso ideal:
 *
 *   - oito dos 99 benefícios têm `slug: null` no JSON;
 *   - um deles se chama "Camel Support benefit", com b minúsculo, contra 98
 *     com B maiúsculo;
 *   - 22 dos 99 não têm efeito publicado nenhum;
 *   - a habilidade `mount` é PROSA dentro do HTML da ancestralidade, em dois
 *     formatos diferentes.
 *
 * Rodar:  node testes/companheiros.test.mjs
 */
globalThis.game = {
  i18n: { lang: "pt-BR", localize: (k) => k, format: (k) => k },
  settings: { get: () => true },
  modules: { get: () => null },
  actors: [],
  user: {},
};

const {
  ehCompanheiro, acaoDeApoiar, efeitoDoApoiar, temHabilidadeMount,
} = await import("../module/scripts/adapters/pf2e/companions.js");

let falhas = 0;
const ok = (descricao, condicao, detalhe = null) => {
  if (!condicao) falhas++;
  console.log(`${condicao ? "ok  " : "FALHA"} ${descricao}${condicao || !detalhe ? "" : ` → ${detalhe}`}`);
};

const acao = (nome, slug, descricao = "") => ({
  name: nome, slug, system: { description: { value: descricao } },
});
const bicho = (nome, classe, acoes = [], ancestral = "") => ({
  name: nome, type: "character",
  class: classe ? { slug: classe, name: classe } : null,
  itemTypes: {
    action: acoes, feat: [],
    ancestry: ancestral ? [{ system: { description: { value: ancestral } } }] : [],
  },
});

// --- quem é companheiro -----------------------------------------------------
ok("companheiro animal é reconhecido",
  ehCompanheiro(bicho("Cavalo", "animal-companion")));
ok("companheiro de construto também",
  ehCompanheiro(bicho("Autômato", "construct-companion")));
ok("eidolon também", ehCompanheiro(bicho("Eidolon", "eidolon")));
ok("um personagem comum NÃO é companheiro",
  !ehCompanheiro(bicho("Sylveth", "cleric")));
ok("um ator sem classe não é companheiro", !ehCompanheiro(bicho("X", null)));
ok("um NPC não é companheiro (o módulo usa fichas de personagem)",
  !ehCompanheiro({ type: "npc", class: { slug: "animal-companion" } }));
ok("ator nulo não explode", !ehCompanheiro(null));
// Rede pelo NOME da classe, para o caso de o slug faltar.
ok("cai no nome da classe quando o slug some",
  ehCompanheiro({ type: "character", class: { slug: null, name: "Animal Companion" }, itemTypes: {} }));

// --- achar a ação de Apoiar -------------------------------------------------
const cavalo = bicho("Cavalo", "animal-companion", [
  acao("Trampling Charge", "trampling-charge"),
  acao("Horse Support Benefit", "horse-support-benefit"),
]);
ok("acha o Apoiar pelo slug", acaoDeApoiar(cavalo)?.slug === "horse-support-benefit");

// Oito itens do módulo têm slug nulo. Se o casamento fosse só por slug, esses
// oito companheiros simplesmente não teriam Apoiar no painel.
const pufferfish = bicho("Baiacu", "animal-companion", [
  acao("Pufferfish Support Benefit", null),
]);
ok("acha o Apoiar pelo NOME quando o slug é nulo",
  acaoDeApoiar(pufferfish)?.name === "Pufferfish Support Benefit");

// E um deles tem "benefit" com b minúsculo.
const camelo = bicho("Camelo", "animal-companion", [acao("Camel Support benefit", null)]);
ok("o casamento por nome ignora maiúsculas", !!acaoDeApoiar(camelo));

ok("sem Apoiar na ficha, devolve null",
  acaoDeApoiar(bicho("Bicho", "animal-companion", [acao("Outra", "outra")])) === null);
ok("companheiro nulo não explode", acaoDeApoiar(null) === null);

// --- o efeito, extraído da descrição ---------------------------------------
// Ler o UUID do texto acompanha o que o módulo publicar. Um mapa nosso com 99
// linhas envelheceria na primeira atualização de conteúdo.
const comEfeito = acao("Horse Support Benefit", "horse-support-benefit",
  '<p>O cavalo investe...</p><p>@UUID[Compendium.pf2e-animal-companions.AC-effects.Item.xe5pfyTYOWMYG1T8]{Effect: Horse Support Benefit}</p>');
ok("extrai o UUID do efeito da descrição",
  efeitoDoApoiar(comEfeito) === "Compendium.pf2e-animal-companions.AC-effects.Item.xe5pfyTYOWMYG1T8");

// 22 dos 99 são assim. Não é defeito: é o normal deles, e quem chama tem de
// tratar o null como caso esperado em vez de erro.
ok("sem efeito publicado, devolve null (é o caso de 22 dos 99)",
  efeitoDoApoiar(acao("Goat Support Benefit", "goat-support-benefit", "<p>Só texto.</p>")) === null);
ok("descrição vazia não explode", efeitoDoApoiar(acao("X", "x")) === null);
ok("item nulo não explode", efeitoDoApoiar(null) === null);

// --- a habilidade `mount`, que é prosa -------------------------------------
// O módulo não modela `mount` de jeito nenhum. É texto dentro do HTML da
// ancestralidade, em DOIS formatos. Este bloco é o mais frágil da integração e
// por isso é o mais testado.
ok("acha `mount` na forma simples",
  temHabilidadeMount(bicho("Cavalo", "animal-companion", [],
    "<p><strong>Size</strong> Large</p><p><strong>Special</strong> mount</p>")));
ok("acha `mount` na forma com link para a ação do sistema",
  temHabilidadeMount(bicho("Alce", "animal-companion", [],
    '<p><strong>Special</strong> @UUID[Compendium.pf2e.actionspf2e.Item.PM5jvValFkbFH3TV]{Mount}</p>')));
ok("acha `mount` com cláusula depois (o camelo tem)",
  temHabilidadeMount(bicho("Camelo", "animal-companion", [],
    "<p><strong>Special</strong> mount; seu camelo ignora os efeitos nocivos do calor</p>")));
ok("tolera espaço dentro da tag",
  temHabilidadeMount(bicho("X", "animal-companion", [],
    "<p><strong> Special </strong> mount</p>")));
ok("um bicho SEM mount devolve falso",
  !temHabilidadeMount(bicho("Urso", "animal-companion", [],
    "<p><strong>Special</strong> ferocity</p>")));
ok("sem bloco Special nenhum, devolve falso",
  !temHabilidadeMount(bicho("Gato", "animal-companion", [], "<p>Um gato.</p>")));
ok("sem ancestralidade, devolve falso",
  !temHabilidadeMount(bicho("Bicho", "animal-companion", [])));
ok("companheiro nulo não explode", !temHabilidadeMount(null));
// A palavra tem de estar no bloco Special, não em qualquer lugar do texto —
// senão "dismount" numa frase qualquer viraria um falso positivo.
ok("a palavra fora do bloco Special NÃO conta",
  !temHabilidadeMount(bicho("Y", "animal-companion", [],
    "<p>Este bicho odeia quem tenta mount nele.</p><p><strong>Special</strong> ferocity</p>")));

import fs from "node:fs";
import { fileURLToPath } from "node:url";
// `fileURLToPath` e não `.pathname`: o caminho deste projeto tem espaços e
// acentos, e `.pathname` devolve a forma percent-encoded, que o fs não abre.
const lerArquivo = (rel, json) => {
  const txt = fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
  return json ? JSON.parse(txt) : txt;
};

// --- Fundir-se no Eidolon ---------------------------------------------------
// Mesma máquina da montaria com os papéis trocados. O que este teste protege é
// a diferença que importa: a fusão NÃO pergunta quem leva o dano, porque a
// regra diz "You can't be separately targeted while you are melded into the
// eidolon". Se alguém um dia copiar a montaria por inteiro para cá, esta linha
// é que vai reclamar.
{
  const taticas = lerArquivo("../module/data/catalog/tactics.json", true);
  const meld = taticas["meld-into-eidolon"];
  ok("o catálogo tem Fundir-se no Eidolon", !!meld);
  ok("ele exige o feat", (meld?.requirements ?? []).some((r) => r.when === "feat:meld-into-eidolon"));
  ok("ele aciona a fusão", meld?.meldAction === true);
  ok("ele NÃO é uma ação de montaria", meld?.mountAction !== true);
  ok("ele não limita tamanho (isso é coisa de montaria)",
    meld?.targeting?.maxTargetSizeDiff === undefined);
  ok("a regra registra que o par não pergunta nada",
    /separately targeted|não pergunta/i.test(meld?.regra ?? ""));

  const fonte = lerArquivo("../module/scripts/adapters/pf2e/mounted.js", false);
  ok("existe a guarda parPergunta", /export function parPergunta/.test(fonte));
  ok("os três interceptadores usam a guarda",
    (fonte.match(/parPergunta\(/g) ?? []).length >= 4);
  ok("a fusão não aplica a penalidade de Reflexos da montaria",
    /rules: eidolon \? \[\]/.test(fonte));
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
