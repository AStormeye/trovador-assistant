/**
 * O AGARRE, que é a única das sete manobras que não é "aplica e esquece".
 *
 * O Will pediu o Agarrar junto com as outras. Ele é diferente de todas:
 *
 *   > Your target is grabbed **until the end of your next turn unless you move
 *   > or your target Escapes**.
 *
 * Três terminações, e o Pathfinder 2e do Foundry **não implementa nenhuma**.
 * Confirmado lendo o sistema 8.5.1: não existe rastro de quem agarrou quem em
 * lugar nenhum. O `references.parent` da condição guarda um id de item do MESMO
 * ator (é o que liga o Desprevenido concedido à sua condição-mãe) e não tem
 * campo para um segundo ator. O Escape rola o teste, manda o card e **não
 * remove condição nenhuma**. E nada acontece quando o agarrador anda.
 *
 * Ou seja: aplicar `grabbed` e ir embora deixaria a mesa com criaturas
 * agarradas para sempre, que é pior que não automatizar. Se o módulo aplica o
 * agarre, o módulo tem de desfazê-lo. É isto aqui.
 *
 * O QUE ESTE ARQUIVO FAZ
 *
 *   1. marca a condição com quem agarrou e em que turno (`marcas`), porque sem
 *      essa marca a cláusula "se você JÁ TINHA o alvo agarrado, ele se solta"
 *      não tem como ser escrita;
 *   2. solta ao fim do turno SEGUINTE de quem agarrou;
 *   3. solta quando quem agarrou se move;
 *   4. solta quando um novo Agarrar do mesmo agarrador falha (a falha do
 *      Agarrar é destrutiva — é a única falha destrutiva das sete);
 *   5. solta quando o agarrado ESCAPA (1.2.1: o Escape entrou no catálogo).
 *
 * O Escape merece uma nota. Ele inverte os papéis — quem age é o agarrado, e o
 * "alvo" da ação é quem o segura, porque é a CD DELE que vale. O sistema não
 * tem como saber quem é o agarrador (não guarda isso em lugar nenhum), então
 * quem responde é a marca que este arquivo grava. E a regra manda soltar "the
 * conditions imposed by your chosen target": de UMA fonte, não de todas. Quem
 * está preso por dois inimigos escapa de um por vez.
 *
 * QUEM EXECUTA. Os ganchos rodam em todo cliente, mas só o GM eleito escreve —
 * senão quatro jogadores tentariam apagar a mesma condição ao mesmo tempo.
 */

import { FLAG_SCOPE, log, t, setting, SETTINGS } from "../../core/constants.js";
import { souOGmEleito } from "../../core/SocketBridge.js";

/** A marca que este módulo grava na condição de agarre. */
export function marcaDeAgarre(origem) {
  const combate = game.combat;
  return {
    agarre: {
      origem: origem?.uuid ?? null,
      origemNome: origem?.name ?? "?",
      rodada: combate?.round ?? null,
      turno: combate?.turn ?? null,
      // Sem encontro aberto não há "fim do seu próximo turno" para medir. A
      // marca guarda o relógio do mundo para o Mestre ao menos poder ver
      // quando aquilo nasceu.
      emTempo: game.time.worldTime,
    },
  };
}

/** Todos os agarres vivos na cena: condição + quem agarrou. */
export function agarresNaCena() {
  const achados = [];
  for (const token of canvas?.tokens?.placeables ?? []) {
    const ator = token.actor;
    if (!ator) continue;
    for (const cond of ator.itemTypes?.condition ?? []) {
      const marca = cond.flags?.[FLAG_SCOPE]?.agarre;
      if (marca?.origem) achados.push({ ator, token, condicao: cond, marca });
    }
  }
  return achados;
}

/**
 * Solta os agarres de `origem` sobre `alvoAtor` (ou sobre todo mundo, se o alvo
 * for omitido). Devolve quantos soltou.
 */
export async function soltar(origem, alvoAtor = null, motivo = "manual") {
  const origemUuid = origem?.uuid ?? null;
  if (!origemUuid) return 0;

  let soltos = 0;
  for (const a of agarresNaCena()) {
    if (a.marca.origem !== origemUuid) continue;
    if (alvoAtor && a.ator !== alvoAtor) continue;
    try {
      await a.ator.deleteEmbeddedDocuments("Item", [a.condicao.id]);
      soltos++;
      log.info(`agarre de ${a.marca.origemNome} sobre ${a.ator.name} desfeito (${motivo})`);
    } catch (err) {
      log.error(`soltar agarre em ${a.ator.name}:`, err?.message ?? err);
    }
  }
  if (soltos) {
    ui.notifications?.info(t("Grapple.Released", { n: soltos, quem: origem.name, motivo: t(`Grapple.Reason.${motivo}`) }));
  }
  return soltos;
}

/**
 * Venceu?
 *
 * "Até o fim do seu PRÓXIMO turno" quer dizer: o turno em que o agarre nasceu
 * não conta; o seguinte, sim. Então só expira quando o turno que acaba de
 * terminar for de quem agarrou E for depois daquele em que a marca nasceu.
 */
function venceu(marca, combate, quemTerminou) {
  if (!combate?.started) return false;
  if (quemTerminou?.actor?.uuid !== marca.origem) return false;
  if (marca.rodada == null) return true;            // nasceu fora de encontro
  return combate.round > marca.rodada || (combate.round === marca.rodada && combate.turn !== marca.turno);
}

/** Um turno terminou: os agarres de quem acabou de jogar podem ter vencido. */
async function aoTerminarTurno(combate, quemTerminouId) {
  if (!souOGmEleito() || !setting(SETTINGS.AUTO_GRAPPLE_UPKEEP, true)) return;
  const quemTerminou = combate?.combatants?.get(quemTerminouId) ?? null;
  if (!quemTerminou) return;

  for (const a of agarresNaCena()) {
    if (!venceu(a.marca, combate, quemTerminou)) continue;
    try {
      await a.ator.deleteEmbeddedDocuments("Item", [a.condicao.id]);
      log.info(`agarre de ${a.marca.origemNome} sobre ${a.ator.name} venceu (fim do turno seguinte)`);
      ui.notifications?.info(t("Grapple.Expired", { quem: a.marca.origemNome, alvo: a.ator.name }));
    } catch (err) {
      log.error(`expirar agarre em ${a.ator.name}:`, err?.message ?? err);
    }
  }
}

export function registrarAgarre() {
  // DOIS ganchos para o mesmo evento, de propósito. O `combatTurnChange` é o
  // gancho certo e existe no Foundry 13+; o `updateCombat` é o que sempre
  // existiu. Registrar os dois custa nada — e este módulo já perdeu uma versão
  // inteira porque eu apostei num gancho só e ele não disparou (o botão do
  // Mestre, na 1.0.0). Uma trava de id impede o trabalho dobrado.
  let ultimo = null;
  const umaVezSo = (combate, quemTerminouId) => {
    const chave = `${combate?.id}:${combate?.round}:${combate?.turn}:${quemTerminouId}`;
    if (chave === ultimo) return;
    ultimo = chave;
    return aoTerminarTurno(combate, quemTerminouId);
  };

  Hooks.on("combatTurnChange", (combate, anterior) => umaVezSo(combate, anterior?.combatantId));
  Hooks.on("updateCombat", (combate) => umaVezSo(combate, combate?.previous?.combatantId));

  /** "unless you move": quem agarrou andou, o agarre acabou. */
  Hooks.on("updateToken", async (tokenDoc, mudanca) => {
    if (!souOGmEleito() || !setting(SETTINGS.AUTO_GRAPPLE_UPKEEP, true)) return;
    if (mudanca?.x === undefined && mudanca?.y === undefined) return;
    const ator = tokenDoc?.actor;
    if (!ator) return;
    // Só quem agarra solta ao andar. Se quem ANDOU foi o agarrado (arrastado
    // pelo Mestre, empurrado, teleportado), a regra não diz que o agarre cai —
    // e inventar isso seria pior que não fazer nada.
    if (!agarresNaCena().some((a) => a.marca.origem === ator.uuid)) return;
    await soltar(ator, null, "movimento");
  });

  log.debug("manutenção do agarre armada (fim de turno e movimento)");
}
