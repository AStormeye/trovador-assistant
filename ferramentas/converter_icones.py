#!/usr/bin/env python3
"""
Converte os PNG gerados pelo Will nos WebP que o Foundry espera.

Por que existe: o gerador de imagens entrega PNG grande e quadrado; o Foundry
quer WebP em dimensões específicas, e três delas não são quadradas nem iguais
entre si. Fazer isso à mão sete vezes é onde se erra um tamanho e ninguém
percebe até a arte aparecer esticada no HUD.

    python3 ferramentas/converter_icones.py <pasta-com-os-png>

Reconhece os arquivos PELO NOME (imunidade.png, recarga.png, …), aplica a
dimensão de destino de cada um e grava em module/assets/. Diz o que entrou e o
que faltou.
"""
import sys
from pathlib import Path

try:
    from PIL import Image
except ImportError:
    sys.exit("Pillow não está instalado:  pip install --break-system-packages Pillow")

# nome → (largura, altura). Os quatro marcadores seguem o padrão do núcleo do
# Foundry (256), medido nos arquivos do servidor; o ícone do manifesto é 512 e
# a capa é a faixa 1170x330 da listagem de pacotes.
DESTINOS = {
    "imunidade": (256, 256),
    "recarga":   (256, 256),
    "saciedade": (256, 256),
    "montado":   (256, 256),
    "fundido":   (256, 256),   # Fundir-se no Eidolon, entrou na 1.4.4
    "merged":    (256, 256),   # nome que o gerador deu ao fundido

    "icone":     (512, 512),
    "capa":      (1170, 330),
}

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / "module" / "assets"


def enquadrar(img, larg, alt):
    """
    Corta pelo centro até a proporção de destino, depois redimensiona.

    Cortar antes de redimensionar é o que evita a arte espremida: uma imagem
    quadrada virando uma faixa 1170x330 tem de PERDER altura, não achatar.
    """
    alvo = larg / alt
    atual = img.width / img.height
    if abs(atual - alvo) > 0.001:
        if atual > alvo:                      # larga demais: corta os lados
            nova = int(img.height * alvo)
            x = (img.width - nova) // 2
            img = img.crop((x, 0, x + nova, img.height))
        else:                                 # alta demais: corta topo e base
            nova = int(img.width / alvo)
            y = (img.height - nova) // 2
            img = img.crop((0, y, img.width, y + nova))
    return img.resize((larg, alt), Image.LANCZOS)


def main(pasta):
    origem = Path(pasta).expanduser().resolve()
    if not origem.is_dir():
        sys.exit(f"não é uma pasta: {origem}")
    SAIDA.mkdir(parents=True, exist_ok=True)

    achados, faltando = [], []
    for nome, (larg, alt) in DESTINOS.items():
        candidatos = [p for p in origem.iterdir()
                      if p.is_file() and p.stem.lower() == nome
                      and p.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp")]
        if not candidatos:
            faltando.append(nome)
            continue
        img = Image.open(candidatos[0]).convert("RGB")  # sem alfa: o Foundry usa
        antes = f"{img.width}x{img.height}"             # quadro cheio, sangrado
        destino = SAIDA / f"{nome}.webp"
        enquadrar(img, larg, alt).save(destino, "WEBP", quality=92, method=6)
        achados.append(f"  {nome:10} {antes:>12} → {larg}x{alt}  "
                       f"({destino.stat().st_size // 1024} KB)")

    print(f"gravado em {SAIDA}")
    print("\n".join(achados) if achados else "  nada convertido")
    if faltando:
        print("\nainda faltam: " + ", ".join(faltando))
    print("\nA marca (marca.svg) não passa por aqui: é SVG monocromático, "
          "escrito à mão.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
