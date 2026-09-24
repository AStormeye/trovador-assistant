/**
 * O GRAU DE SUCESSO decide o que acontece — e com quem.
 *
 * Aberto na 1.2.0 pelas ações ofensivas que o Will pediu: *"eles também possuem
 * um range, também requerem uma rolagem, alguns tem imunidades, e seria
 * interessante já aplicar os efeitos"*.
 *
 * Até aqui, todo efeito do módulo ia para o ALVO e não dependia do resultado: o
 * Escudo entra na ficha de quem lançou, a cura entra em quem foi curado, ponto.
 * As manobras de combate quebram as duas premissas de uma vez:
 *
 *   - o resultado importa (assustado 2 no crítico, assustado 1 no sucesso,
 *     NADA na falha);
 *   - e **três das sete punem quem agiu**. Errar feio um Empurrão derruba
 *     VOCÊ. Um motor que mande "resultado → aplica no alvo" erra essas três de
 *     um jeito que só aparece em mesa, no pior momento.
 *
 * Por isso cada entrada do catálogo declara, por grau, uma lista de coisas a
 * aplicar com `to: "target"` ou `to: "origin"` — explícito, dado, conferível.
 *
 * O QUE ESTE MOTOR NÃO FAZ, DE PROPÓSITO. Nem tudo que a regra manda pode ser
 * automatizado com honestidade:
 *
 *   - **movimento forçado** (Empurrar, Reposicionar). A regra do Reposicionar
 *     exige que o alvo fique dentro do SEU alcance durante todo o caminho e não
 *     atravesse obstáculos. Arrastar o token por linha reta ignoraria as duas
 *     coisas.
 *   - **resultado permissivo.** A falha crítica do Reposicionar diz que o alvo
 *     *pode* mover você; a do Agarrar dá ao alvo a ESCOLHA entre agarrar você
 *     ou derrubar você. "Pode" e "ou" são decisões de jogador, não de módulo.
 *   - **dano** (o 1d6 do Derrubar crítico). Dano passa por IWR e por uma
 *     rolagem; inventar um número seria o erro que a regra R5 existe para
 *     impedir.
 *   - **qual item cai** no Desarmar crítico.
 *
 * Nesses casos a entrada declara `note` em vez de `apply`, e o módulo ESCREVE
 * no chat o que a regra manda fazer. Um aviso que diz a coisa certa vale mais
 * que uma automação que faz a coisa errada.
 */

import { log, t, rotulo } from "../../core/constants.js";
import { aplicarUuid } from "./effects.js";
import { marcaDeAgarre, soltar } from "./grapple.js";
import { SocketBridge } from "../../core/SocketBridge.js";

/** Os quatro graus, no nome que o PF2e usa em `flags.pf2e.context.outcome`. */
export const GRAUS = ["criticalSuccess", "success", "failure", "criticalFailure"];

/** O grau que esta mensagem de chat carrega, ou null. */
export function grauDaMensagem(msg) {
  const grau = msg?.flags?.pf2e?.context?.outcome ?? null;
  return GRAUS.includes(grau) ? grau : null;
}

/**
 * Aplica o que o catálogo declarou para este grau.
 *
 * @param {Actor}  ator   quem agiu
 * @param {object} spec   a entrada do catálogo, com `outcomes`
 * @param {object[]} alvos candidatos escolhidos no painel
 * @param {ChatMessage} msg o card de resultado
 */
export async function aplicarPorGrau(ator, spec, alvos, msg) {
  const grau = grauDaMensagem(msg);
  if (!grau) {
    log.debug(`${spec.id}: o card não declara grau de sucesso — nada a aplicar`);
    return null;
  }

  const regra = spec.outcomes?.[grau];
  const nome = rotulo(spec.label, spec.id);
  if (!regra) {
    log.debug(`${spec.id}: nada declarado para "${grau}"`);
    return { grau, aplicados: 0, avisos: 0 };
  }

  const alvoAtor = alvos?.[0]?.actor ?? null;
  const destinos = { target: alvoAtor ? [alvoAtor] : [], origin: [ator] };

  // A falha do Agarrar é a única falha DESTRUTIVA das sete: "se você já tinha o
  // alvo agarrado ou preso usando um Agarrar, essas condições no alvo
  // terminam". Vem antes de aplicar qualquer coisa, porque na falha crítica o
  // alvo se solta E pode revidar — as duas coisas no mesmo grau.
  let soltos = 0;
  if (regra.release) {
    soltos = await SocketBridge.executeAsGM("grapple.soltar", {
      origemUuid: ator?.uuid ?? null,
      alvoUuid: alvoAtor?.uuid ?? null,
      motivo: "regra",
    }) ?? 0;
  }

  // ESCAPE: os papéis se invertem. Quem age é o AGARRADO, e o "alvo" da ação é
  // quem o segura — porque é a CD DELE que vale. Então a soltura procura os
  // agarres cuja ORIGEM é o alvo e cujo portador sou eu.
  //
  // E solta só os DAQUELE agarrador: a regra diz "the grabbed, immobilized, and
  // restrained conditions imposed by YOUR CHOSEN TARGET" — de uma fonte, não de
  // todas. Quem está preso por dois inimigos escapa de um por vez.
  if (regra.escape) {
    soltos = await SocketBridge.executeAsGM("grapple.soltar", {
      origemUuid: alvoAtor?.uuid ?? null,
      alvoUuid: ator?.uuid ?? null,
      motivo: "escape",
    }) ?? 0;
    if (!soltos) {
      log.info(`${spec.id}: o teste passou, mas não havia agarre deste alvo para soltar`);
    }
  }

  let aplicados = 0;
  for (const passo of regra.apply ?? []) {
    const lista = destinos[passo.to ?? "target"] ?? [];
    if (!lista.length) {
      log.warn(`${spec.id}: "${passo.to}" não resolveu ninguém — passo ignorado`);
      continue;
    }
    // A escrita vai pelo GM eleito: um jogador não tem permissão de criar
    // condição na ficha do inimigo, que é justamente o caso normal aqui.
    const r = await SocketBridge.executeAsGM("outcome.aplicar", {
      uuid: passo.uuid,
      atoresUuid: lista.map((a) => a.uuid),
      origemUuid: ator?.uuid ?? null,
      valor: passo.value ?? null,
      selecoes: passo.selections ?? null,
      // `grapple: true` no passo manda gravar a marca que o arquivo do agarre
      // usa para saber de quem é o agarre e quando ele vence.
      agarre: passo.grapple === true,
      etiqueta: `${spec.id}/${grau}`,
    });
    aplicados += r?.aplicados ?? 0;
  }

  // O que a regra manda e o módulo NÃO faz sozinho vai para o chat, em nome de
  // quem agiu, visível para todos — é informação de mesa, não erro.
  const avisos = [regra.note, ...(regra.notes ?? [])].filter(Boolean);
  for (const chave of avisos) {
    const texto = rotulo(chave, chave);
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: ator }),
      flavor: `<strong>${foundry.utils.escapeHTML(nome)}</strong> — ${t(`Outcome.Degree.${grau}`)}`,
      content: `<p class="trovador-assistant-nota">${texto}</p>`,
    });
  }

  log.info(`${spec.id}: grau "${grau}" → ${aplicados} aplicado(s), ${soltos} solto(s), ` +
           `${avisos.length} aviso(s)`);
  return { grau, aplicados, soltos, avisos: avisos.length };
}

/** Handler de socket. Registrado uma vez, no `activate()` do adaptador. */
export function registrarAplicacaoPorGrau() {
  SocketBridge.register("outcome.aplicar", async (p) => {
    const origem = p.origemUuid ? await fromUuid(p.origemUuid).catch(() => null) : null;
    const atores = [];
    for (const uuid of p.atoresUuid ?? []) {
      const a = await fromUuid(uuid).catch(() => null);
      if (a) atores.push(a);
    }
    if (!atores.length) return { aplicados: 0, pulados: 0, total: 0 };
    return aplicarUuid(p.uuid, atores, {
      origem,
      valor: p.valor,
      selecoes: p.selecoes,
      marcas: p.agarre ? marcaDeAgarre(origem) : null,
      etiqueta: p.etiqueta,
    });
  });

  SocketBridge.register("grapple.soltar", async (p) => {
    const origem = p.origemUuid ? await fromUuid(p.origemUuid).catch(() => null) : null;
    const alvo = p.alvoUuid ? await fromUuid(p.alvoUuid).catch(() => null) : null;
    return soltar(origem, alvo, p.motivo ?? "regra");
  });

  log.debug("aplicação por grau de sucesso armada");
}
