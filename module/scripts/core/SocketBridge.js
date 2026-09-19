/**
 * Roteamento de mutações para o GM eleito (decisão D7).
 *
 * Por que existe: um jogador não tem permissão de update no ator do aliado, nem
 * de escrever em world settings. Toda escrita passa por aqui; quem executa é o
 * GM ativo.
 *
 * Desenho: UMA função é registrada no socketlib (`dispatch`), e ela consulta um
 * mapa local de handlers. Assim as fases seguintes acrescentam handlers a
 * qualquer momento, sem depender da ordem do hook `socketlib.ready`.
 */

import { MODULE_ID, log } from "./constants.js";

const handlers = new Map();
let socket = null;

/** O GM que deve executar as escritas. Idioma do próprio núcleo do Foundry. */
export function gmEleito() {
  return game.users?.activeGM ?? null;
}

export function souOGmEleito() {
  return gmEleito() === game.user;
}

async function dispatch(nome, payload) {
  const fn = handlers.get(nome);
  if (!fn) throw new Error(`${MODULE_ID}: handler "${nome}" não registrado`);
  return fn(payload);
}

export const SocketBridge = {
  /** Registra um handler. Pode ser chamado a qualquer momento, por qualquer fase. */
  register(nome, fn) {
    if (handlers.has(nome)) log.warn(`handler "${nome}" sobrescrito`);
    handlers.set(nome, fn);
    return this;
  },

  get disponivel() { return socket !== null; },
  get handlers() { return [...handlers.keys()]; },

  /**
   * Executa `nome` no GM eleito. Se EU já sou o GM eleito, executa aqui mesmo —
   * mandar pelo socket para si próprio é desperdício e atrasa a resposta.
   *
   * Sem socketlib e sem GM eleito, tenta localmente: funciona para quem tem
   * permissão, falha com mensagem clara para quem não tem.
   */
  async executeAsGM(nome, payload) {
    if (souOGmEleito()) return dispatch(nome, payload);

    if (socket) return socket.executeAsGM("dispatch", nome, payload);

    if (!gmEleito()) {
      log.warn(`"${nome}" sem GM conectado — nada foi executado`);
      ui.notifications?.warn(game.i18n.localize("TROVADOR-ASSISTANT.Socket.NoGM"));
      return null;
    }

    log.warn(`"${nome}" sem socketlib — tentando localmente`);
    return dispatch(nome, payload);
  },

  /** Chamado no hook `socketlib.ready`. */
  init() {
    if (!globalThis.socketlib) {
      log.warn("socketlib ausente — jogadores não conseguirão aplicar efeitos em aliados");
      return false;
    }
    try {
      socket = socketlib.registerModule(MODULE_ID);
      socket.register("dispatch", dispatch);
      log.info("socketlib registrado");
      return true;
    } catch (err) {
      // Causa clássica: falta "socket": true no module.json. Deixe o erro visível.
      log.error("falha ao registrar no socketlib:", err?.message ?? err);
      socket = null;
      return false;
    }
  },
};
