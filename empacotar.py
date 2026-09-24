#!/usr/bin/env python3
"""
Gera o pacote de instalação a partir de module/.

UM zip só, sempre com o mesmo nome. Houve uma fase em que eu gerava dois, e um
deles ficava com a versão velha no nome — o Will instalou o errado e perdemos
uma rodada de teste. Nunca mais.

Uso:  python3 empacotar.py
"""
import json, os, shutil, zipfile

BASE = os.path.dirname(os.path.abspath(__file__))
ORIGEM = os.path.join(BASE, "module")
DESTINO = os.path.join(BASE, "_instalar")
PASTA = os.path.join(DESTINO, "trovador-assistant")
ZIP = os.path.join(DESTINO, "trovador-assistant.zip")

versao = json.load(open(os.path.join(ORIGEM, "module.json"), encoding="utf-8"))["version"]

# Pasta pronta para arrastar
if os.path.isdir(PASTA):
    shutil.rmtree(PASTA, ignore_errors=True)
os.makedirs(PASTA, exist_ok=True)
for raiz, _, arquivos in os.walk(ORIGEM):
    rel = os.path.relpath(raiz, ORIGEM)
    os.makedirs(os.path.join(PASTA, rel), exist_ok=True)
    for a in arquivos:
        shutil.copy2(os.path.join(raiz, a), os.path.join(PASTA, rel, a))

# Zip com a pasta DENTRO dele, para o unzip cair no lugar certo
with zipfile.ZipFile(ZIP, "w", zipfile.ZIP_DEFLATED) as z:
    for raiz, _, arquivos in os.walk(PASTA):
        for a in arquivos:
            cheio = os.path.join(raiz, a)
            z.write(cheio, os.path.relpath(cheio, DESTINO))

n = len(zipfile.ZipFile(ZIP).namelist())
print(f"versão {versao} · {n} arquivos")
print(f"pasta: {PASTA}")
print(f"zip:   {ZIP}")

sobrando = [f for f in os.listdir(DESTINO)
            if f.endswith(".zip") and f != "trovador-assistant.zip"]
if sobrando:
    print("\n!! ATENÇÃO: há outros .zip em _instalar que NÃO são o pacote atual:")
    for f in sobrando:
        print("   -", f, "→ apague, é armadilha")
