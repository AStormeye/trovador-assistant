/**
 * SUSTENTAR — FASE 9b (E6).
 *
 * Uma ação com `sustain` marca cada efeito que aplica com uma INSTÂNCIA
 * (`flags.trovador-assistant.instancia`): id, ação, variante, origem, início,
 * teto e Destiny. Não há registro paralelo: a instância é a soma dos efeitos
 * que carregam o id, e some quando eles somem (o sistema os expira).
 *
 * Sustentar = reescrever `system.start` desses efeitos para AGORA, com a
 * iniciativa da origem. A duração do efeito ("até o fim do seu próximo turno",
 * decisão do Will em 2026-10-21) faz o resto — o relógio é do sistema (R5).
 * Depois a Destiny se repete, com nova escolha de aliado quando ela tem uma.
 *
 * Regras de mesa embutidas: uma vez por turno por instância, e nunca além do
 * teto (`maxSeconds`, 1 minuto no Pronounce).
 */

import { log, t, rotulo } from "./constants.js";
import { atende } from "./condicoes.js";
import { ActionCatalog } from "./ActionCatalog.js";
import { SocketBridge } from "./SocketBridge.js";
import * as Destinos from "./Destinos.js";
import { resolver as resolverAlvos } from "./TargetResolver.js";

/** Chave do turno atual: sustentar duas vezes no mesmo turno é recusado. */
export function chaveDoTurno() {
  const c = game.combat;
  if (c?.started) return `${c.id}:${c.round}:${c.turn}`;
  return `t:${game.time.worldTime}`;
}

/** As instâncias vivas desta origem, já agrupadas. */
export function instanciasDe(origem, adaptador) {
  const efeitos = adaptador?.instanceEffects?.(origem) ?? [];
  const mapa = new Map();
  for (const { ator, efeito, instancia } of efeitos) {
    let g = mapa.get(instancia.id);
    if (!g) {
      const base = ActionCatalog.obter(instancia.acao);
      const variante = (base?.variants ?? []).find((v) => v.id === instancia.variante);
      g = {
        ...instancia,
        nome: [rotulo(base?.label, instancia.acao), variante ? rotulo(variante.label, variante.id) : null]
          .filter(Boolean).join(" — "),
        alvos: [],
        secundarios: [],
      };
      mapa.set(instancia.id, g);
    }
    if (instancia.papel === "secundario") g.secundarios.push(ator);
    else if (instancia.papel !== "destino") g.alvos.push(ator);
    if (instancia.sustentadoEm && (!g.sustentadoEm || instancia.sustentadoEm > g.sustentadoEm)) {
      g.sustentadoEm = instancia.sustentadoEm;
    }
  }
  const agora = game.time.worldTime;
  return [...mapa.values()].map((g) => ({
    ...g,
    jaNesteTurno: g.sustentadoEm === chaveDoTurno() || g.inicioTurno === chaveDoTurno(),
    noTeto: g.teto != null && agora >= g.teto,
  }));
}

/** Sustenta uma instância e repete a Destiny. */
export async function sustentar(id, { origem, origemToken, adaptador, semDestino = false, cascata = true }) {
  const inst = instanciasDe(origem, adaptador).find((i) => i.id === id);
  if (!inst) return void ui.notifications?.warn(t("Sustain.Gone"));
  if (inst.jaNesteTurno) return void ui.notifications?.warn(t("Sustain.AlreadyThisTurn", { nome: inst.nome }));
  if (inst.noTeto) return void ui.notifications?.warn(t("Sustain.MaxReached", { nome: inst.nome }));

  const n = await SocketBridge.executeAsGM("instancia.sustentar", {
    id, origemUuid: origem.uuid, chave: chaveDoTurno(),
  });
  ui.notifications?.info(t("Sustain.Done", { nome: inst.nome, n: n ?? 0 }));

  const base = ActionCatalog.obter(inst.acao);

  // `sustain.all` (Eternal Litany): "When you Sustain a pronouncement, you also
  // Sustain all your other pronouncements. Only the Destiny of the pronouncement
  // you chose repeats."
  if (cascata && base?.sustain?.all && atende([base.sustain.all], { origem, adaptador }).ok) {
    for (const outra of instanciasDe(origem, adaptador)) {
      if (outra.id === id || outra.jaNesteTurno || outra.noTeto) continue;
      await SocketBridge.executeAsGM("instancia.sustentar", { id: outra.id, origemUuid: origem.uuid, chave: chaveDoTurno() });
    }
  }

  // Destiny: "Each time you Sustain a pronouncement that has a Destiny, the
  // Destiny's effect occurs again at no extra action cost." Unbroken Litany
  // sustenta SEM repetir a Destiny (`semDestino`).
  if (!inst.destino || semDestino) return;
  const spec = base ? ActionCatalog.comVariante(base, inst.variante) : null;
  const def = spec?.destinies?.[inst.destino];
  if (!def) return;

  let secundario = null;
  if (def.secondary) {
    const candidatos = inst.alvos.map((a) => ({
      actor: a, actorUuid: a.uuid, name: a.name, isSelf: a === origem,
      tokenId: a.getActiveTokens?.()?.[0]?.id ?? a.id,
    }));
    // O mesmo resolvedor do painel: alcance com os feats, e quem estaria
    // bloqueado (a Faith escolhe justamente entre esses).
    let resultado = { alcance: spec?.targeting?.rangeFeet ?? 60, candidatos: [] };
    try {
      if (origemToken) resultado = resolverAlvos(origemToken, spec.targeting ?? {}, { adapter: adaptador, spec });
    } catch (err) { log.warn("sustentar: alvos —", err?.message ?? err); }
    const escolha = await Destinos.escolherSecundario({ id: inst.destino, ...def }, {
      origemToken, adaptador, escolhidos: candidatos, resultado,
    }, { anterior: inst.secundarios[0]?.uuid ?? null });
    if (escolha === false) return;
    secundario = escolha?.actor ?? null;

    // A Faith troca de aliado ao sustentar: "the previous one stops being
    // affected". Quem sai perde o efeito (e o fim dele gera a imunidade normal).
    if ((def.steps ?? []).some((p) => p.do === "join")) {
      const sai = inst.secundarios.filter((a) => a.uuid !== secundario?.uuid);
      if (sai.length) {
        await SocketBridge.executeAsGM("instancia.remover", {
          id, atoresUuid: sai.map((a) => a.uuid), papel: "secundario",
        });
      }
      if (secundario && inst.secundarios.some((a) => a.uuid === secundario.uuid)) secundario = null;
    }
  }

  await Destinos.executar({ id: inst.destino, def }, {
    origem, origemToken, adaptador, spec, secundario, sustentando: true,
    primarios: inst.alvos,
    instancia: { id: inst.id, acao: inst.acao, variante: inst.variante, origem: inst.origem,
                 inicio: inst.inicio, teto: inst.teto, destino: inst.destino,
                 inicioTurno: inst.inicioTurno, sustentadoEm: chaveDoTurno() },
  });
  log.info(`${inst.nome}: sustentado`);
}
