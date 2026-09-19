# Versionamento

O repositório já existe nesta pasta, com o commit inicial feito:

```
23d3acb  fase-1: scaffold do Trovador Assistant 0.1.0   (43 arquivos)
```

Branch `main`. Autor configurado **só neste repositório** (não mexi no seu git
global): `William (O Trovador) <wildbladewhd@gmail.com>`.

## Publicar no GitHub — seu passo

Eu não consigo dar push daqui: não tenho suas credenciais do GitHub, e é assim
que deve ser. No PowerShell, na pasta do projeto:

```powershell
# 1. crie o repositório em https://github.com/new
#    nome: trovador-assistant
#    PRIVADO (veja a nota abaixo antes de escolher público)
#    NÃO marque "Add a README" — o repo local já tem tudo

# 2. conecte e envie
git remote add origin https://github.com/AStormeye/trovador-assistant.git
git push -u origin main
```

Se pedir senha, use um **Personal Access Token** (Settings → Developer settings →
Personal access tokens → Fine-grained, escopo `Contents: Read and write` só
neste repositório), não a senha da conta.

### Público ou privado?

Este repositório contém **o pacote de trabalho inteiro**, não só o módulo:
`00_CONTEXTO.md`, `01_ARQUITETURA.md`, `research/` e os `workflow/FASE_*`.
Isso é ótimo para o desenvolvimento — qualquer agente que clone o repo tem todo
o contexto — mas significa expor suas decisões de projeto e a pesquisa.

Recomendação: **privado agora**. Na hora de distribuir (FASE 8), a release
publica só o `module.zip`, que não carrega nada disso. Se depois você quiser o
código aberto, dá para separar em dois repositórios.

## Limitação desta sessão — leia antes de usar git aqui

Esta sessão **não tem permissão para apagar arquivos** na sua pasta. O git
precisa apagar os próprios arquivos de trabalho (`.git/index.lock`,
`.git/objects/**/tmp_obj_*`), então cada comando git que eu rodo deixa lixo
para trás, que eu movo para `_to_delete/`.

**Apague a pasta `_to_delete/` quando puder** — são 70 arquivos inúteis, e
`_to_delete/` já está no `.gitignore`, então não vai para o repositório.

Enquanto essa permissão não existir, prefira rodar os comandos git você mesmo,
no PowerShell. Se eu precisar commitar, eu aviso e limpo depois.

Sintoma típico se sobrar um lock: `Another git process seems to be running in
this repository`. A solução é apagar `.git\index.lock`.

## Convenção de commit

`fase-N: <verbo no infinitivo> <o quê>` — ex.: `fase-2: implementar TimeService`.
Toda fase concluída fecha com um commit que atualiza o `PROGRESSO.md`.
