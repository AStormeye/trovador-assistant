# 13 — Achados do teste do Will (2026-10-22, antes da sessão de jogo)

## Pedidos/defeitos relatados pelo Will
1. **Pathmuncher:** os talentos de Mandato (Advanced/Greater Mandate e afins) aparecem **bloqueados** na seleção.
2. **Spiritwire Attunement** criou uma entrada de conjuração inteira para uma magia só (Will não gostou).
3. **Spirit Edge** deveria disparar o ataque (Strike) para funcionar.
4. **Pronounce pela ficha:** ao usar a ação, abrir uma caixa única: 1 ou 2 ações → Blessing ou Malediction → Destiny (se 2 ações) → aplicar.
5. **Sustentar no início do turno:** pop-up automático no início do turno do Hieromancer listando os pronunciamentos sustentáveis (marcar quais sustentar) e as habilidades que sustentam (Unbroken Litany, Eternal Litany etc.). O que não for sustentado: no **fim do turno** os efeitos saem e as imunidades nascem.

## Visto no console (cliente "Gamemaster", painel do Claude — é o GM eleito)
- Assistant 1.5.0 carregou: 77 ações, 16 cooldowns + catálogo externo do eion-homebrew (6 + 2 ações, 3 + 2 cooldowns). OK.
- Anoint aplicou "Effect: Anointed" em Lúmen, Mykhael Puricordiz, Nyssara e Vlad Zoca (4/4). OK.
- `hieromancer-blessing-immunity` nasceu em Unknown Adventurer e em Mykhael **no fim do efeito** — conferir se o fim foi por expiração legítima ou por remoção indevida.
- **Duplicata:** o Unknown Adventurer está com DOIS "Effect: Hieromancer's Blessing" — investigar (aplicação dupla / porOrigem / efeito arrastado à mão).
- Erros de terceiros (não nossos): pf2e-quick-creature-builder (`html.find`), arms-reach (`getFlag`), pf2e-summons-assistant (`summoner`), illandril-token-tooltips (`worldTransform`). Aviso libWrapper Necromancer Thrall Helper × Trovador Assistant (applyDamage).

## Captura de log da sessão
Instalada no painel do Claude (`window._eionLog`, console + erros + chat), para ler ao fim da sessão. Se a página recarregar, a captura se perde.
