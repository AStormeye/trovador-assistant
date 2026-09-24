# Instalar o Trovador Assistant no seu Foundry

Seu servidor: VPS Ubuntu, serviço systemd `foundryvtt`, dataPath
`/home/ubuntu/foundrydata`. Os módulos ficam em
`/home/ubuntu/foundrydata/Data/modules/`.

Já está tudo pronto na pasta **`_instalar`** deste projeto:

- `_instalar\trovador-assistant\` → a pasta do módulo, com o nome certo
- `_instalar\trovador-assistant.zip` → a mesma coisa compactada

O destino final, em qualquer dos caminhos, é:

```
/home/ubuntu/foundrydata/Data/modules/trovador-assistant/module.json
```

O `module.json` precisa ficar **direto dentro** de `trovador-assistant/`. Se
sobrar uma pasta no meio, o Foundry não enxerga o módulo e não dá erro nenhum —
ele simplesmente não aparece na lista.

---

## Caminho A — arrastar pelo Explorer (tente este primeiro)

1. Abra o **Z:\** (RaiDrive) e navegue até
   `Z:\home\ubuntu\foundrydata\Data\modules`
2. Arraste a pasta `_instalar\trovador-assistant` para dentro.
3. Confira que ficou `Z:\home\ubuntu\foundrydata\Data\modules\trovador-assistant\module.json`
4. Reinicie o serviço (Termius): `sudo systemctl restart foundryvtt`
5. Vá para **Conferir se funcionou**, embaixo.

Se o Windows reclamar de permissão ou a cópia falhar no meio, o RaiDrive está
montado só para leitura — siga o caminho B.

---

## Caminho B — Termius (funciona sempre)

**1. Enviar o arquivo.** No Termius, abra o SFTP da sua VPS, e envie
`_instalar\trovador-assistant.zip` para a pasta `/home/ubuntu/`.

**2. Abrir o terminal SSH** e colar estas linhas, uma de cada vez:

```bash
cd /home/ubuntu/foundrydata/Data/modules
unzip -o ~/trovador-assistant.zip
```

O zip já contém a pasta `trovador-assistant/` dentro dele, então o `unzip` cria
tudo no lugar certo sozinho.

**3. Conferir que ficou certo:**

```bash
ls /home/ubuntu/foundrydata/Data/modules/trovador-assistant/module.json
```

Tem que imprimir o caminho. Se der "No such file or directory", pare e me
mostre o que `ls -R /home/ubuntu/foundrydata/Data/modules/trovador-assistant`
devolve.

**4. Reiniciar o Foundry:**

```bash
sudo systemctl restart foundryvtt
```

---

## Conferir se funcionou

1. Abra o mundo **eion**.
2. **Configurações → Gerenciar Módulos** → marque **Trovador Assistant** →
   *Salvar*. O mundo recarrega.
3. **F12 → Console**. Procure por estas quatro linhas:

```
trovador-assistant | init
trovador-assistant | adaptador pf2e ativo
trovador-assistant | PF2e 8.5.0 sobre Foundry 14.367
trovador-assistant | Trovador Assistant 0.1.0 pronto (pf2e)
```

4. Digite `TrovadorAssistant` e dê Enter. Tem que devolver um objeto com
   `inert: false`.

5. **Não pode aparecer:**
   `socketlib | Failed to register socket for module 'trovador-assistant'`

Nesta versão o módulo não faz mais nada — ele carrega e fica quieto. É esse o
objetivo da FASE 1.

---

## Se der errado

| Sintoma | O que é |
|---|---|
| O módulo não aparece na lista | O `module.json` não está na raiz da pasta. Rode `ls -R` no passo 3 do caminho B. |
| `Failed to register socket` | O Foundry não releu o manifest. Um F5 não basta: `sudo systemctl restart foundryvtt`. |
| `modo inerte — nenhum adaptador` | Você abriu um mundo que não é PF2e. |
| Avisos sobre `removeExpiredEffects` / `iwr` | Alguém desligou essas settings do sistema depois da FASE 0. Ligue de novo. |
| Erros vermelhos de outros módulos | O mundo já tinha isso antes (`pf2e-quick-creature-builder`, `aoe-easy-resolve`, `monks-combat-marker`). Não são nossos. |

## Ao atualizar depois — CORRIGIDO em 2026-09-24

A instrução anterior aqui estava errada e custou uma rodada de teste inteira:
o Will trocou os arquivos, o Foundry continuou anunciando a versão antiga, e o
teste da FASE 3 rodou contra o código da 0.1.0.

**Duas caches atrapalham, e as duas precisam ser limpas:**

1. **O Foundry lê os `module.json` quando o SERVIÇO inicia**, e guarda a lista
   de pacotes em memória. Recarregar o mundo não relê o manifesto — a versão
   anunciada continua a antiga.
2. **O navegador guarda os `.js` do módulo em cache.** Um F5 comum pode servir
   o código velho.

Então, toda vez que atualizar:

```bash
sudo systemctl restart foundryvtt
```

e no navegador **Ctrl+Shift+R** (recarga forçada), não F5.

**Como saber se pegou:** no console, `game.modules.get("trovador-assistant").version`
tem de mostrar a versão que você acabou de instalar. Se mostrar a antiga, ainda
é cache — ou os arquivos não chegaram ao disco.

**Se o RaiDrive (Z:\) falhar em silêncio**, que é um risco conhecido do SFTP
montado, use o caminho B: zip por SFTP + `unzip` pelo terminal.
