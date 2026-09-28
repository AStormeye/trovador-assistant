# Publicar no GitHub e deixar instalável pelo Foundry

Mesmo desenho do Trovador Shapeshift, com uma diferença de layout que vale
entender antes: **ali o repositório inteiro é o módulo; aqui o repositório é o
pacote de trabalho** (pesquisa, testes, documentação) e o módulo mora em
`module/`. O que o Foundry recebe continua idêntico — o workflow monta o zip de
dentro dessa pasta, com o `module.json` na raiz do zip, que é o que o Foundry
exige. A diferença só aparece para quem abre o repositório, e aí é vantagem:
o histórico de decisões e os dez arquivos de teste ficam junto do código.

---

## 1. Criar o repositório

O `origin` local já aponta para `https://github.com/AStormeye/trovador-assistant.git`,
mas **o repositório ainda não existe**. Crie em <https://github.com/new>:

- Nome: `trovador-assistant`
- **Público** (para aparecer na listagem oficial do Foundry ele precisa estar
  acessível; o Shapeshift é público)
- **Sem** README, sem .gitignore, sem licença — o repositório local já tem os
  três, e marcar essas caixas cria um commit que briga com o `push`.

## 2. Subir

Na pasta do pacote (`D:\William\OEM\5 - Impérios Despedaçados\Trovador - Assistant Module`):

```bash
git push -u origin main
```

São 38 commits. Se o GitHub recusar por autenticação, é só o credential helper
do Windows pedindo login uma vez.

## 3. Publicar a versão

```bash
git tag v1.4.6
git push origin v1.4.6
```

O workflow `.github/workflows/release.yml` acorda sozinho e faz, nesta ordem:

1. **roda os dez arquivos de teste** — e aborta se algum falhar. Publicar é a
   última coisa que deveria acontecer sem conferência: depois que a release
   existe, o Foundry de quem instalou vai buscá-la sozinho;
2. reescreve `module/module.json` com a versão da tag e as URLs derivadas do
   próprio repositório, em vez de escritas à mão;
3. monta o `module.zip` de dentro de `module/` e confere que o `module.json`
   ficou na raiz do zip;
4. cria a release `v1.4.6` com `module.json` e `module.zip` anexados, e no
   corpo só a seção desta versão do CHANGELOG.

## 4. A URL de instalação

Depois da primeira release, esta URL é permanente — ela sempre aponta para a
última versão, então serve tanto para instalar quanto para atualizar:

```
https://github.com/AStormeye/trovador-assistant/releases/latest/download/module.json
```

No Foundry: **Add-on Modules → Install Module** → colar a URL → Install.

Para baixar à mão, o `module.zip` de qualquer release serve: basta extrair
dentro de `Data/modules/trovador-assistant/`.

---

## Das próximas vezes

Só isto, depois de fechar a versão:

```bash
git push
git tag v1.4.7 && git push origin v1.4.7
```

A tag é a fonte da verdade da versão. Se o `module.json` e a tag discordarem,
**vale a tag**, e o workflow avisa no log — mas o certo é subir o
`module/module.json` já com o número certo, que é o que o `empacotar.py` faz.

## Se a release sair errada

Apagar a release e a tag no GitHub e marcar de novo funciona, mas só até
alguém ter instalado. O Foundry guarda a versão que baixou; se a v1.4.6
quebrada já rodou na mesa de alguém, o caminho honesto é **publicar uma
v1.4.7** em vez de reescrever a história de uma tag que outra pessoa já tem.
