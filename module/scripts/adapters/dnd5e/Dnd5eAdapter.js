/**
 * STUB. Existe para provar o contrato de extensibilidade (decisão D2) — se este
 * arquivo precisar de algo que o SystemAdapter não oferece, a interface está
 * errada. Não é usado em mesa.
 */

import { SystemAdapter } from "../../core/SystemAdapter.js";
import { log } from "../../core/constants.js";

export class Dnd5eAdapter extends SystemAdapter {
  static get systemId() { return "dnd5e"; }

  activate() {
    log.warn("adaptador dnd5e é um STUB — nenhuma automação disponível");
  }
}
