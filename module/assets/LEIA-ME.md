# assets/

As artes próprias do módulo. Geradas pelo Will em PNG e convertidas por
`ferramentas/converter_icones.py` para WebP nas dimensões que o Foundry usa —
256×256 é o padrão dos ícones do núcleo, medido nos arquivos do servidor.

| Arquivo | Tamanho | Onde aparece |
|---|---|---|
| `imunidade.webp` | 256×256 | as 8 imunidades de alvo, no HUD e na ficha |
| `recarga.webp` | 256×256 | Escudo, Escudo de Vidro, Renascer em Pedra Viva |
| `saciedade.webp` | 256×256 | Colheita Fresca |
| `montado.webp` | 256×256 | efeito `trovador-montado` |
| `fundido.webp` | 256×256 | efeito `trovador-fundido` (Invocador) |
| `icone.webp` | 512×512 | `media.type = "icon"` no manifesto |
| `capa.webp` | 1170×330 | `media.type = "cover"` no manifesto |
| `marca.svg` | vetor | a classe `.ta-marca`: botão da ficha e ferramenta do Mestre |

A `marca.svg` é monocromática e usa `currentColor` de propósito: a barra de
controles do Foundry tinge o ícone conforme o estado, e cor embutida brigaria
com isso. Ela entra como MÁSCARA no CSS, não como `<img>`, porque imagem não se
deixa tingir.

Os PNG originais ficam em `_artes-brutas/`, fora do pacote instalável.
