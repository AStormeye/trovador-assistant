/** Escolhe o adaptador de sistema pelo `game.system.id`. */

import { log } from "./constants.js";

export class AdapterRegistry {
  #adapters = new Map();
  #active = null;

  /** @param {typeof import("./SystemAdapter.js").SystemAdapter} AdapterClass */
  register(AdapterClass) {
    const id = AdapterClass.systemId;
    if (!id) throw new Error("adaptador sem systemId");
    this.#adapters.set(id, AdapterClass);
    return this;
  }

  /** Resolve e instancia o adaptador do sistema em uso. */
  resolve() {
    const AdapterClass = this.#adapters.get(game.system.id);
    this.#active = AdapterClass ? new AdapterClass() : null;
    return this.#active;
  }

  /** @returns {import("./SystemAdapter.js").SystemAdapter|null} */
  get active() { return this.#active; }

  get registeredIds() { return [...this.#adapters.keys()]; }

  /** true quando nenhum adaptador cobre o sistema atual: o módulo fica inerte. */
  get inert() { return this.#active === null; }

  logState() {
    if (this.inert) {
      log.warn(`modo inerte — nenhum adaptador para o sistema "${game.system.id}"`,
               `(registrados: ${this.registeredIds.join(", ")})`);
    } else {
      log.info(`adaptador ${this.#active.systemId} ativo`);
    }
  }
}
