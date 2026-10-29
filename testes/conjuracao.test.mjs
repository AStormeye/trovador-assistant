/**
 * Conjurar pelo Assistant GASTA o recurso — e, se o sistema recusar, nada entra.
 *
 * Achado da mesa de 2026-10-22: o Haste foi aplicado "pela via item". A
 * cascata de vias tratava a recusa do `cast()` do PF2e (sem espaço) como
 * "via indisponível" e seguia para `item`, que posta o card da magia sem
 * gastar nada. Este teste roda o `resolverAcao` de verdade com dublês da ficha
 * e da entrada de conjuração (mesma semântica do PF2e 8.6.1: recusa = aviso e
 * nenhum card).
 *
 * Rodar:  node testes/conjuracao.test.mjs
 */
const mensagens = [];
globalThis.game = {
  messages: { get size() { return mensagens.length; } },
  settings: { get: () => { throw new Error("sem settings"); } },
  i18n: { localize: (k) => k, format: (k) => k },
  user: { targets: new Set() },
  time: { worldTime: 0 },
  combat: null,
  pf2e: { actions: null },
  modules: { get: () => null },
};
globalThis.Hooks = { on: () => 1, off: () => {}, once: () => 1, callAll: () => {} };
globalThis.canvas = { tokens: { get: () => null }, grid: { units: "ft" } };
globalThis.ui = { notifications: { info() {}, warn() {}, error() {} } };
globalThis.foundry = { utils: { randomID: () => "x" } };
globalThis.fromUuid = async () => null;
globalThis.fromUuidSync = () => null;
globalThis.ChatMessage = { getSpeakerActor: () => null };

const { resolverAcao } = await import("../module/scripts/adapters/pf2e/resolve.js");

let falhas = 0;
const conferir = (d, ok, det = "") => {
  if (!ok) falhas++;
  console.log(`${ok ? "ok  " : "FALHA"} ${d}${ok || !det ? "" : ` → ${det}`}`);
};

/** Entrada espontânea com N espaços no rank 3. */
function ficha(espacos) {
  const entrada = {
    isPrepared: false, isFlexible: false, isInnate: false,
    system: { slots: { slot3: { value: espacos, max: 3 } } },
    async cast(magia) {
      if (this.system.slots.slot3.value <= 0) return;           // recusa: aviso, sem card
      this.system.slots.slot3.value--;
      mensagens.push({ conjurada: magia.name });
    },
  };
  const haste = {
    name: "Haste", slug: "haste", type: "spell", rank: 3, system: { location: {} },
    spellcasting: entrada,
    async toMessage() { mensagens.push({ cardSolto: true }); },
  };
  return { ator: { id: "a1", name: "Conjurador", itemTypes: { spell: [haste], action: [], feat: [] } }, entrada };
}
const spec = {
  id: "haste", match: { slugs: ["haste"], itemTypes: ["spell"] },
  resolution: { via: ["spell", "item"] },
};

{
  mensagens.length = 0;
  const { ator, entrada } = ficha(1);
  const s = await resolverAcao(ator, spec, []);
  conferir("com espaço: resolve pela via spell", s?.via === "spell", s?.via);
  conferir("com espaço: o espaço foi gasto", entrada.system.slots.slot3.value === 0);
  conferir("com espaço: um card de conjuração", mensagens.length === 1 && mensagens[0].conjurada);
}
{
  mensagens.length = 0;
  const { ator } = ficha(0);
  const s = await resolverAcao(ator, spec, []);
  conferir("sem espaço: a resolução volta RECUSADA", s?.recusado === true, JSON.stringify(s));
  conferir("sem espaço: NÃO cai para a via item", mensagens.length === 0, JSON.stringify(mensagens));
}
{
  mensagens.length = 0;
  const { ator } = ficha(0);
  const s = await resolverAcao(ator, { ...spec, resolution: { via: ["item"] } }, []);
  conferir("catálogo só com 'item': magia com entrada não posta card de graça",
    s === null && mensagens.length === 0, JSON.stringify({ s, mensagens }));
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntudo verde");
process.exit(falhas ? 1 : 0);
