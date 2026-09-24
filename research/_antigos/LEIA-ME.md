# Roteiros antigos — não rode mais

Substituídos por **`research/TESTE.js`**, o arquivo único.

Ficaram aqui por serem o registro de como cada fase foi verificada, e porque
alguns carregam diagnósticos que valeram a pena na época. Tudo o que eles
testavam está no `TESTE.js`:

| arquivo | o que testava | onde está agora |
|---|---|---|
| `fase0-diagnostico.js` | ambiente, versões, settings do sistema | `TA.versao()` e `TA.autoteste()` |
| `fase0b-ponte-efeitos.js` | A17 — expiração durante encontro | `TA.autoteste()` + item 10 da lista manual |
| `fase3-teste-alvos.js` | régua, aliança, linha de efeito, paredes | `TA.regua()` e `TA.parede()` |
| `fase4-teste-cooldowns.js` | escopo global vs por curandeiro | `TA.escopo()` e `TA.escrita()` |
| `fase5-teste-resolucao.js` | probe, bloqueio, agrupamento | `TA.probe()`, `TA.bloqueio()`, `TA.escrita()` |
| `fase7-teste-consolidado.js` | a primeira tentativa de juntar tudo | absorvido inteiro |

Se precisar de um deles, o histórico do git tem todos.
