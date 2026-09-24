/**
 * Medição de distância pelas regras do Pathfinder 2e.
 *
 * REGRA (A10): o caminho principal é `token.distanceTo(alvo, { reach })`, que é
 * o helper do PRÓPRIO sistema. Tudo que é regra no PF2e — alcance, reach,
 * flanqueio, auras — passa por ele. Se medíssemos com `canvas.grid.measurePath`
 * direto, o módulo divergiria do sistema em casos reais, e o jogador veria dois
 * números diferentes para a mesma distância.
 *
 * O fallback abaixo só existe para quando não há um TokenPF2e (um ponto solto,
 * ou um sistema sem o helper). Ele espelha `measureDistanceCuboid` do sistema.
 */

import { log } from "../../core/constants.js";

/**
 * Regra do grid quadrado no PF2e: a primeira diagonal custa 5 pés, a segunda 10,
 * alternando. `floor(n * 1.5)` reproduz isso exatamente — 1 diagonal = 5 ft,
 * 2 = 15, 3 = 20, 4 = 30.
 *
 * O fator 1.75 é a aproximação do sistema para diagonais em três eixos (com
 * elevação).
 *
 * E a exceção do CRB p.455: **alcance de 10 pés atinge 2 quadrados na
 * diagonal**, o que a contagem 5/10/5 ingênua não daria. É o `reduction`.
 */
function distanciaEmQuadrados({ nx, ny, nz = 0 }, reach = null) {
  const ordenados = [nx, ny, nz].sort((a, b) => a - b);
  const diagonalDupla = ordenados[0];
  const diagonal = ordenados[1] - ordenados[0];
  const reta = ordenados[2] - ordenados[1];
  const reducao = (diagonal + diagonalDupla > 1 && reach === 10) ? 1 : 0;
  return Math.floor(diagonalDupla * 1.75 + diagonal * 1.5 + reta) - reducao;
}

/** Retângulo que o sistema usa para medir: tokens Tiny ocupam 1 quadrado. */
function limites(token) {
  return token?.mechanicalBounds ?? token?.bounds ?? null;
}

/** Distância entre bordas de dois retângulos, em pixels; 0 se há sobreposição. */
function separacao(r0, r1) {
  const dx = r1.right <= r0.left ? r0.left - r1.right
           : r0.right <= r1.left ? r1.left - r0.right
           : 0;
  const dy = r1.bottom <= r0.top ? r0.top - r1.bottom
           : r0.bottom <= r1.top ? r1.top - r0.bottom
           : 0;
  return { dx, dy };
}

/** Elevação em pés: 0 quando os intervalos verticais se sobrepõem. */
function separacaoVertical(a, b) {
  const faixa = (t) => {
    const base = t?.document?.elevation ?? 0;
    const altura = t?.actor?.dimensions?.height ?? 0;
    return [base, base + altura];
  };
  const [a0, a1] = faixa(a);
  const [b0, b1] = faixa(b);
  if (a0 <= b1 && b0 <= a1) return 0;
  return b0 > a1 ? b0 - a1 : a0 - b1;
}

/**
 * @param {Token} origem
 * @param {Token} alvo
 * @param {{reach?: number|null}} [opcoes]
 * @returns {number} distância em pés (ou na unidade da cena)
 */
export function medir(origem, alvo, { reach = null } = {}) {
  if (!origem || !alvo) return NaN;
  if (origem === alvo) return 0;

  // Caminho principal: o helper do sistema.
  if (typeof origem.distanceTo === "function") {
    try { return origem.distanceTo(alvo, { reach }); }
    catch (err) { log.debug("token.distanceTo falhou, usando o fallback:", err?.message); }
  }

  const r0 = limites(origem);
  const r1 = limites(alvo);
  if (!r0 || !r1 || !canvas?.grid) return NaN;

  const tamanho = canvas.grid.size;
  const porQuadrado = canvas.grid.distance;

  // Grid não quadrado (hex, gridless): o PF2e delega ao núcleo.
  if (canvas.grid.type !== CONST.GRID_TYPES.SQUARE) {
    try {
      return Math.round(canvas.grid.measurePath([
        { x: origem.center.x, y: origem.center.y },
        { x: alvo.center.x, y: alvo.center.y },
      ]).distance);
    } catch { return NaN; }
  }

  const { dx, dy } = separacao(r0, r1);
  const dzPes = separacaoVertical(origem, alvo);
  const quadrados = distanciaEmQuadrados({
    nx: Math.ceil(Math.abs(dx) / tamanho),
    ny: Math.ceil(Math.abs(dy) / tamanho),
    nz: Math.ceil(dzPes / porQuadrado),
  }, reach);

  return quadrados * porQuadrado;
}

/**
 * Linha de efeito. NÃO é linha de visão (regra explícita do PF2e: visibilidade
 * é irrelevante; só barreira física sólida bloqueia). Por isso testamos contra
 * as paredes que bloqueiam MOVIMENTO, não visão — janela e grade deixam passar.
 *
 * DEFEITO CORRIGIDO EM 2026-09-24: eu traçava um único raio de centro a centro,
 * e numa cena com muitas paredes até aliados ADJACENTES apareciam bloqueados.
 *
 * A JUSTIFICATIVA DA AMOSTRAGEM MÚLTIPLA é textual, e é a palavra "entirely":
 *
 *     "You have line of effect unless a creature is ENTIRELY behind a solid
 *      physical barrier."  (Player Core pg. 426)
 *
 * Se basta o alvo NÃO estar inteiramente atrás da barreira, então qualquer
 * parte exposta garante linha de efeito — e um único raio centro a centro
 * reprovaria um alvo com metade do corpo à vista. A regra complementar diz o
 * mesmo por outro lado: "usually a 1-foot-square gap is enough".
 *
 * Por isso amostramos vários pontos dos DOIS espaços e basta um caminho livre.
 * Tokens encostados passam direto, porque não há espaço para barreira entre eles.
 *
 * NÃO CONFUNDIR COM COBERTURA: cobertura tem, sim, procedimento geométrico
 * explícito no PF2e, e é centro a centro — "draw a line from the center of your
 * space to the center of the target's space". São mecânicas diferentes, com
 * efeitos diferentes. Cobertura não é assunto deste módulo por ora; se vier a
 * ser, use aquela regra, não esta.
 *
 * E a fórmula "de um canto do seu espaço ao primeiro canto do alvo" NÃO existe
 * em PF2e — é de D&D 5e. Detalhes e citações em research/05_geometria_alcance.md.
 *
 * Continua sendo aproximação, e o julgamento final é do Mestre — é por isso que
 * a setting `enforceLineOfEffect` vem desligada por padrão.
 */
export function temLinhaDeEfeito(origem, alvo) {
  const backend = CONFIG.Canvas?.polygonBackends?.move;
  if (!backend?.testCollision || !origem?.center || !alvo?.center) return true;

  // Encostados: não há espaço para uma parede entre os dois.
  try {
    if (typeof origem.distanceTo === "function" &&
        origem.distanceTo(alvo) <= (canvas.grid?.distance ?? 5)) return true;
  } catch { /* segue para o teste geométrico */ }

  // Amostra os DOIS lados. Só o centro da origem era assimétrico: um token
  // Grande tem o centro no meio de quatro quadrados, e uma parede interna
  // bloqueava saídas que na prática existem pelas bordas.
  const pontos = (token) => {
    const r = token.mechanicalBounds ?? token.bounds;
    const saida = [{ x: token.center.x, y: token.center.y }];
    if (!r) return saida;
    const recuo = Math.min((canvas.grid?.size ?? 100) * 0.2, r.width / 4, r.height / 4);
    saida.push(
      { x: r.left + recuo,  y: r.top + recuo },
      { x: r.right - recuo, y: r.top + recuo },
      { x: r.left + recuo,  y: r.bottom - recuo },
      { x: r.right - recuo, y: r.bottom - recuo },
    );
    return saida;
  };

  for (const de of pontos(origem)) {
    for (const para of pontos(alvo)) {
      try {
        if (!backend.testCollision(de, para, { type: "move", mode: "any" })) return true;
      } catch (err) {
        log.debug("teste de linha de efeito falhou:", err?.message);
        return true; // na dúvida, não bloqueia: o Mestre decide
      }
    }
  }
  return false;
}
