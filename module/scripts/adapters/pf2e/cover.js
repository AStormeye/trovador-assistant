/**
 * COBERTURA — a única parte disto que o Pathfinder 2e do Foundry não faz.
 *
 * Pedido do Will: *"Get Cover (apenas se o personagem estiver adjacente a uma
 * parede ou algo que permita a ele fazer isso)"*. O "apenas se" é o pedido
 * inteiro, e é justamente o que falta no sistema.
 *
 * O QUE O SISTEMA JÁ FAZ, e que este arquivo NÃO refaz:
 *
 *   - a ação `take-cover` existe e está registrada;
 *   - ela aplica sozinha o `Effect: Cover`;
 *   - esse efeito modela os quatro graus (menor, padrão, maior, e o
 *     "maior só contra ataques à distância" de quem está caído) com um
 *     ChoiceSet e modificadores predicados. É bem feito. Refazer seria
 *     empilhar dois efeitos e dobrar o bônus.
 *
 * O QUE O SISTEMA NÃO FAZ, conferido no código 8.5.1:
 *
 *   1. **Não detecta cobertura.** Não há `checkForCover`, não há lógica de
 *      parede, não há API para perguntar "o token A tem cobertura do token B".
 *      Cobertura, ali, é um efeito que alguém aplica à mão escolhendo o grau.
 *   2. **Nunca expira o efeito.** A duração do `Effect: Cover` é `unlimited`,
 *      enquanto a regra impressa diz que a cobertura acaba quando você sai do
 *      quadrado, usa uma ação de ataque, fica inconsciente, ou a encerra de
 *      graça. As quatro são responsabilidade nossa.
 *
 * Então é aqui que o módulo acrescenta alguma coisa: **decidir se há cobertura
 * para tomar**, e **tirá-la quando a regra manda**.
 *
 * O QUE ESTA DETECÇÃO É, honestamente: uma aproximação de VTT. A regra fala em
 * "um obstáculo que poderia bloquear armas" e em "estar perto de um elemento
 * que permita tomar cobertura" — coisas que um Mestre julga olhando o mapa. O
 * que o Foundry sabe é onde estão as PAREDES. Então a pergunta que esta função
 * responde é "há uma parede que bloqueia a um quadrado de você?", e o Mestre
 * continua podendo aplicar o efeito à mão quando o mapa disser outra coisa.
 * O módulo não recusa: ele avisa. Ver `DECISAO` no fim do arquivo.
 */

import { log, t, setting, SETTINGS } from "../../core/constants.js";
import { souOGmEleito } from "../../core/SocketBridge.js";

/** O `Effect: Cover` do sistema. Conferido no 8.5.1. */
export const UUID_COBERTURA = "Compendium.pf2e.other-effects.Item.I9lfZUiCwMiGogVi";

/** Os graus, exatamente como o ChoiceSet do efeito os nomeia. */
const GRAUS = {
  lesser:         { bonus: 1, level: "lesser" },
  standard:       { bonus: 2, level: "standard" },
  greater:        { bonus: 4, level: "greater" },
  "greater-prone": { bonus: 4, level: "greater-prone" },
};

/** Distância, em pés, de um ponto ao segmento de uma parede. */
function distanciaAteParede(ponto, parede) {
  const c = parede?.document?.c ?? parede?.c;
  if (!Array.isArray(c) || c.length < 4) return Infinity;
  const [x1, y1, x2, y2] = c;
  const dx = x2 - x1, dy = y2 - y1;
  const comprimento = dx * dx + dy * dy;
  // Parede de comprimento zero: distância até o ponto.
  const tt = comprimento === 0 ? 0
    : Math.max(0, Math.min(1, ((ponto.x - x1) * dx + (ponto.y - y1) * dy) / comprimento));
  const px = x1 + tt * dx, py = y1 + tt * dy;
  const emPixels = Math.hypot(ponto.x - px, ponto.y - py);

  const porQuadrado = canvas?.grid?.size ?? 100;
  const pesPorQuadrado = canvas?.grid?.distance ?? 5;
  return (emPixels / porQuadrado) * pesPorQuadrado;
}

/** Esta parede serve de cobertura? Porta aberta não serve. */
function paredeConta(parede) {
  const d = parede?.document;
  if (!d) return false;
  const NENHUM = CONST?.WALL_MOVEMENT_TYPES?.NONE ?? 0;
  const ABERTA = CONST?.WALL_DOOR_STATES?.OPEN ?? 1;
  if (d.door && d.ds === ABERTA) return false;          // porta escancarada não cobre
  return d.move !== NENHUM || d.sight !== NENHUM;
}

/** O ator já está sob um `Effect: Cover`? Devolve o efeito e o grau. */
export function coberturaAtual(ator) {
  const efeito = (ator?.itemTypes?.effect ?? [])
    .find((e) => e.sourceId === UUID_COBERTURA && !e.isExpired);
  if (!efeito) return null;
  const escolha = efeito.flags?.pf2e?.rulesSelections?.cover ?? null;
  return { efeito, grau: escolha?.level ?? null, bonus: escolha?.bonus ?? null };
}

/**
 * HÁ COBERTURA PARA TOMAR?
 *
 * Os três caminhos da linha de Requisitos da ação, na ordem em que a regra os
 * lista: *"You are benefiting from standard cover, are near a feature that
 * allows you to take cover, or are prone."*
 *
 * @returns {{pode: boolean, grau: string|null, motivo: string, distancia: number|null}}
 */
export function coberturaDisponivel(token) {
  const ator = token?.actor ?? null;
  if (!token || !ator) return { pode: false, grau: null, motivo: t("Cover.NoToken"), distancia: null };

  // 1. Já sob cobertura PADRÃO → sobe para maior. (Cobertura MENOR não serve:
  //    a regra diz "standard cover", e menor é o +1 que uma criatura dá.)
  const atual = coberturaAtual(ator);
  if (atual?.grau === "standard") {
    return { pode: true, grau: "greater", motivo: t("Cover.FromStandard"), distancia: 0 };
  }
  if (atual?.grau === "greater" || atual?.grau === "greater-prone") {
    return { pode: false, grau: atual.grau, motivo: t("Cover.AlreadyGreater"), distancia: 0 };
  }

  // 2. Caído → cobertura MAIOR, mas só contra ataques à distância. O efeito do
  //    sistema tem um grau próprio para isso (`greater-prone`), que suprime os
  //    bônus de Reflexos e Furtividade. Não é o mesmo que cobertura maior.
  const caido = ator.hasCondition?.("prone") === true;

  // 3. Perto de uma parede.
  const limite = canvas?.grid?.distance ?? 5;
  let maisPerto = Infinity;
  try {
    for (const parede of canvas?.walls?.placeables ?? []) {
      if (!paredeConta(parede)) continue;
      const d = distanciaAteParede(token.center, parede);
      if (d < maisPerto) maisPerto = d;
      if (maisPerto <= limite) break;
    }
  } catch (err) {
    log.warn("varredura de paredes falhou:", err?.message ?? err);
    maisPerto = Infinity;
  }
  const perto = maisPerto <= limite;

  if (perto) {
    return {
      pode: true,
      grau: atual ? "greater" : "standard",
      motivo: t("Cover.NearWall", { d: Math.round(maisPerto), unidade: canvas?.grid?.units ?? "ft" }),
      distancia: maisPerto,
    };
  }
  if (caido) {
    return { pode: true, grau: "greater-prone", motivo: t("Cover.Prone"), distancia: null };
  }
  return {
    pode: false,
    grau: null,
    motivo: t("Cover.Nothing", {
      d: Number.isFinite(maisPerto) ? Math.round(maisPerto) : "?",
      unidade: canvas?.grid?.units ?? "ft",
    }),
    distancia: Number.isFinite(maisPerto) ? maisPerto : null,
  };
}

/**
 * Aplica o `Effect: Cover` com o grau JÁ ESCOLHIDO.
 *
 * O ChoiceSet do efeito abre um pop-up perguntando o grau sempre que o efeito é
 * criado fora do fluxo do sistema. Como aqui o grau foi DETECTADO, perguntar
 * seria pedir ao jogador que repita o que o módulo acabou de descobrir. A
 * pré-escolha é escrita em `rule.selection`, que é o mesmo caminho que o
 * próprio sistema usa para o escudo-torre.
 */
export async function aplicarCobertura(ator, grau = "standard") {
  const escolha = GRAUS[grau] ?? GRAUS.standard;
  const doc = await fromUuid(UUID_COBERTURA);
  if (!doc) { log.warn("Effect: Cover não encontrado no compêndio"); return null; }

  const fonte = doc.toObject();
  fonte._id = null;
  const regra = (fonte.system?.rules ?? []).find((r) => r.key === "ChoiceSet");
  if (regra) regra.selection = { ...escolha };
  else log.warn("Effect: Cover sem ChoiceSet — o sistema pode ter mudado a modelagem");

  // Substitui em vez de empilhar: dois efeitos de cobertura dariam dois bônus
  // de circunstância, e o de cima nem sempre é o maior.
  const anterior = coberturaAtual(ator);
  if (anterior) await ator.deleteEmbeddedDocuments("Item", [anterior.efeito.id]);

  const [criado] = await ator.createEmbeddedDocuments("Item", [fonte]);
  log.info(`cobertura ${escolha.level} (+${escolha.bonus}) aplicada em ${ator.name}`);
  return criado ?? null;
}

/** Tira a cobertura. Devolve true se havia o que tirar. */
export async function removerCobertura(ator, motivo = "manual") {
  const atual = coberturaAtual(ator);
  if (!atual) return false;
  await ator.deleteEmbeddedDocuments("Item", [atual.efeito.id]);
  log.info(`cobertura de ${ator.name} encerrada (${motivo})`);
  return true;
}

/**
 * AS TERMINAÇÕES, que o sistema não implementa.
 *
 * *"Take Cover lasts until you move from your current space, use an attack
 * action, become unconscious, or end it as a free action."* A duração do efeito
 * no compêndio é `unlimited` — ou seja, sem isto a cobertura fica para sempre,
 * e uma personagem atravessa o mapa inteiro com +2 de CA.
 *
 * As três primeiras são automatizáveis; a quarta é o botão no painel.
 */
export function registrarCobertura() {
  const ligado = () => setting(SETTINGS.AUTO_COVER_UPKEEP, true);

  // "until you move from your current space"
  Hooks.on("updateToken", async (tokenDoc, mudanca) => {
    if (!souOGmEleito() || !ligado()) return;
    if (mudanca?.x === undefined && mudanca?.y === undefined) return;
    const ator = tokenDoc?.actor;
    if (ator && await removerCobertura(ator, "movimento")) {
      ui.notifications?.info(t("Cover.EndedMove", { nome: ator.name }));
    }
  });

  // "use an attack action"
  Hooks.on("createChatMessage", async (msg) => {
    if (!souOGmEleito() || !ligado()) return;
    try {
      const ctx = msg?.flags?.pf2e?.context ?? {};
      const ehAtaque = ctx.type === "attack-roll"
        || (ctx.traits ?? []).includes("attack")
        || (ctx.options ?? []).includes("trait:attack");
      if (!ehAtaque) return;
      const ator = msg.actor ?? ChatMessage.getSpeakerActor?.(msg.speaker ?? {});
      if (ator && await removerCobertura(ator, "ataque")) {
        ui.notifications?.info(t("Cover.EndedAttack", { nome: ator.name }));
      }
    } catch (err) {
      log.debug("fim de cobertura por ataque falhou:", err?.message ?? err);
    }
  });

  // "become unconscious"
  Hooks.on("createItem", async (item) => {
    if (!souOGmEleito() || !ligado()) return;
    if (item?.type !== "condition" || item.slug !== "unconscious") return;
    const ator = item.parent;
    if (ator) await removerCobertura(ator, "inconsciente");
  });

  log.debug("manutenção da cobertura armada (movimento, ataque, inconsciência)");
}

/**
 * DECISÃO, registrada para quem vier depois.
 *
 * O módulo **avisa e não recusa** quando não encontra parede perto. A regra
 * fala em "um elemento que permita tomar cobertura", e um mapa tem caixotes,
 * pilares desenhados no piso, carroças e mesas que não são paredes no Foundry.
 * Recusar com base numa varredura de paredes seria o módulo achando que sabe
 * mais que o Mestre sobre o próprio mapa dele. Então a linha do alvo diz
 * "nenhuma parede a menos de 5 pés" e deixa a pessoa decidir.
 *
 * O contrário — aplicar cobertura em campo aberto sem dizer nada — seria pior,
 * e é o que acontece hoje sem o módulo.
 */
