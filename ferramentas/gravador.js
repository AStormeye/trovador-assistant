/**
 * GRAVADOR DE SESSÃO — cole no console (F12) do cliente que vai jogar.
 *
 * Por que isto existe, em vez de eu abrir uma janela e ficar olhando: eu não
 * fico. Eu só enxergo o Foundry no instante em que o Will me chama, e o que
 * interessa num teste de mesa quase sempre aconteceu dez minutos antes — o
 * card que não saiu, o erro que passou no meio de duzentas linhas. Um
 * gravador na página guarda esse "antes" para quando eu chegar.
 *
 * E ele grava no cliente de QUEM JOGA, o que importa mais do que parece: o
 * Mestre e o jogador veem coisas diferentes, e metade dos defeitos deste
 * módulo morou exatamente nessa diferença.
 *
 * O buffer vive no localStorage e sobrevive a F5. O gancho, não: depois de
 * recarregar a página, cole de novo — o que já foi gravado continua lá.
 */
(() => {
  const CHAVE = "TA_LOG";
  const LIMITE = 1200;                 // entradas; o resto é descartado pelo começo
  const INTERESSA = /trovador|libwrapper|socketlib|pf2e|assistant/i;

  const carregar = () => { try { return JSON.parse(localStorage.getItem(CHAVE) ?? "[]"); } catch { return []; } };
  let buffer = carregar();
  const gravar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(buffer.slice(-LIMITE))); } catch { /* cota cheia: segue em memória */ } };

  const anotar = (nivel, args) => {
    let txt;
    try { txt = args.map(a => typeof a === "string" ? a : (a?.message ?? JSON.stringify(a))).join(" "); }
    catch { txt = String(args[0]); }
    // Erro entra sempre; o resto só se for do módulo ou da vizinhança dele.
    if (nivel !== "error" && !INTERESSA.test(txt)) return;
    buffer.push({ t: new Date().toISOString().slice(11, 19), nivel, txt: txt.slice(0, 1200) });
    if (buffer.length > LIMITE) buffer = buffer.slice(-LIMITE);
    gravar();
  };

  if (!globalThis.__TA_GRAVANDO__) {
    for (const nivel of ["log", "info", "warn", "error", "debug"]) {
      const original = console[nivel].bind(console);
      console[nivel] = (...args) => { try { anotar(nivel, args); } catch {} return original(...args); };
    }
    addEventListener("error", (e) => anotar("error", [`[window] ${e.message} @ ${e.filename}:${e.lineno}`]));
    addEventListener("unhandledrejection", (e) => anotar("error", [`[promise] ${e.reason?.message ?? e.reason}`]));
    globalThis.__TA_GRAVANDO__ = true;
  }

  globalThis.TA_LOG = {
    get tamanho() { return buffer.length; },
    texto() {
      const cab = `sessão ${game.world?.id} · módulo ${game.modules.get("trovador-assistant")?.version}`
        + ` · Foundry ${game.version} · ${game.user.name}${game.user.isGM ? " (GM)" : ""}`;
      return [cab, "", ...buffer.map(e => `${e.t} ${e.nivel.toUpperCase().padEnd(5)} ${e.txt}`)].join("\n");
    },
    copiar() { const t = this.texto(); game.clipboard?.copyPlainText?.(t) ?? navigator.clipboard?.writeText?.(t);
               ui.notifications?.info(`Log copiado (${buffer.length} linhas).`); return buffer.length; },
    limpar() { buffer = []; gravar(); return "buffer limpo"; },
  };

  console.log(`%c[TA_LOG] gravando. ${buffer.length} linha(s) no buffer.`
    + `\n  TA_LOG.copiar()  copia tudo para colar no chat`
    + `\n  TA_LOG.limpar()  zera antes de um teste novo`,
    "color:#b07de8;font-weight:bold");
})();
