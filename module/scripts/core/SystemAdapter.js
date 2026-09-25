/**
 * Contrato que todo adaptador de sistema implementa.
 *
 * REGRA R3: o núcleo não conhece PF2e. Tudo que for específico de sistema mora
 * num adaptador. Se você precisar escrever `game.system.id === "pf2e"` fora de
 * `adapters/pf2e/`, a abstração está errada — registre como pendência.
 *
 * Os métodos abaixo são stubs. Cada FASE preenche a sua parte:
 *   FASE 3 → alvos e distância
 *   FASE 4 → efeitos, cooldowns e reações
 *   FASE 5 → descoberta de ação e resolução
 */
export class SystemAdapter {
  /** @returns {string} id do sistema que este adaptador cobre. */
  static get systemId() {
    throw new Error("SystemAdapter.systemId não implementado");
  }

  get systemId() {
    return this.constructor.systemId;
  }

  /** Chamado uma vez, no `ready`, quando este adaptador é o ativo. */
  activate() {}

  // --- descoberta (FASE 5) ---------------------------------------------------
  /** @returns {object|null} ActionSpec correspondente ao item, ou null. */
  matchAction(_item, _catalog) { return null; }
  /** @returns {string[]} roll options para resolver os `when` do catálogo. */
  getRollOptions(_actor, _item) { return []; }
  /** @returns {string} "untrained"|"trained"|"expert"|"master"|"legendary" */
  getProficiencyRank(_actor, _statistic) { return "untrained"; }

  // --- alvos (FASE 3) --------------------------------------------------------
  /** Todos os tokens que podem ser considerados, antes de qualquer regra. */
  getUniverse(_originToken) { return []; }
  getPartyMembers() { return []; }
  getTokensFor(_actorLike) { return []; }
  measureDistance(_originToken, _targetToken, _options) { return NaN; }
  /** Alcance de uma magia de toque: o reach desarmado, não "adjacente". */
  getUnarmedReach(_token) { return 5; }
  tokensOf(_ator) { return []; }
  /** Modo exploração: o sistema tem o conceito de "grupo com token próprio"? */
  partyOf(_ator) { return null; }
  partyToken(_ator) { return null; }
  partyMembers(_ator) { return []; }
  hasEquippedWeaponWithTrait(_ator, _trait) { return false; }
  coverAvailable(_ator) { return { pode: false, grau: null, motivo: "", distancia: null }; }
  /** Companheiros animais: o sistema pode nem ter o conceito. */
  isCompanion(_ator) { return false; }
  visibleCompanions() { return []; }
  companionOf(_ator) { return null; }
  companionOverview(_ator) { return { marcado: false }; }
  hasLineOfEffect(_originToken, _targetToken) { return true; }
  isAlly(_originActor, _targetActor) { return false; }
  isWilling(_originActor, _targetActor) { return true; }
  /**
   * Imunidade / aplicabilidade para um ActionSpec concreto.
   * @returns {{status: string, detalhe?: string, endsAt?: number}|null}
   *          null quando não há impedimento. Preenchido na FASE 4.
   */
  checkApplicability(_actor, _spec, _originActor) { return null; }

  // --- efeitos e cooldowns (FASE 4) -----------------------------------------
  async applyEffect(_targetActor, _effectUuidOrSource, _context) {}
  findCooldownEffect(_actor, _spec, _originActor) { return null; }
  isImmuneTo(_actor, _effectLike) { return false; }

  // --- resolução (FASE 5) ----------------------------------------------------
  async rollCheck(_actor, _statistic, _dc, _options) { return null; }
  async applyHealing(_actor, _formula, _context) {}
  async applyDamage(_actor, _formula, _context) {}
  async setCondition(_actor, _slug, _value) {}

  // --- tempo (FASE 2) --------------------------------------------------------
  /**
   * Gancho chamado pelo TimeService a cada mudança de worldTime, só no GM eleito.
   * É aqui que mora a correção de A17 no adaptador PF2e.
   */
  async onWorldTimeChange(_worldTime, _dt) {}

  /** @returns {string|null} data in-world formatada, ou null para usar o fallback. */
  formatWorldTime(_worldTime) { return null; }

  // --- reações (FASE 4) ------------------------------------------------------
  registerReactionWatchers(_engine) {}

  // --- UI (FASE 5) -----------------------------------------------------------
  injectSheetUI(_sheetApp, _rootEl, _open) {}
  injectChatButtons(_message, _html) {}
}
