# FASE 8 — Testes, polimento e empacotamento

## Antes de começar
Todas as fases anteriores concluídas. Leia os handoffs.

## Tarefas
1. **Roteiro de teste** em `TESTE.md`, cobrindo no mínimo:
   - alcance: adjacente, 4 diagonais (30 ft), reach 10 na diagonal, parede;
   - imunidade: global vs per-origin, Continual Recovery, Godless Healing;
   - Shield: expira sem bloquear (sem cooldown) vs bloqueia (10 min) **e recarrega**
     — passados 10 min o efeito de imunidade some e o cantrip volta a ser lançável,
     inclusive com `removeExpiredEffects` desligada;
   - Treat Wounds bloqueia **qualquer** curandeiro por 1 h; Battle Medicine só
     bloqueia **o próprio** curandeiro, por 1 dia;
   - tempo: avanço e **retrocesso** do relógio, rodada de combate, troca de cena;
   - multi-cliente: GM + 2 jogadores, nenhuma escrita duplicada;
   - sem GM conectado: degradação clara, sem erro no console;
   - sem socketlib: aviso claro, funcionalidade de GM intacta;
   - conflito com pf2e-automations ativo: aviso, sem duplicar efeito.
2. Revisar i18n: nenhuma string hard-coded; en + pt-BR completos.
3. CSS na identidade O Trovador (roxo/vinho + laranja).
4. `README.md` e `CHANGELOG.md` do módulo; `INSTALL.md` no pacote.
5. Empacotar `module.zip` + `module.json` e publicar em
   GitHub Releases (`AStormeye/trovador-assistant`), versão `1.0.0`.
6. Página de download em `AStormeye.github.io`, no mesmo padrão do Shapeshift.
7. Atualizar `PROGRESSO.md` e registrar o que ficou para a v1.1.

## Critério de aceite
Instalação limpa a partir do manifest do Release, num mundo PF2e do Will,
passando o roteiro de `TESTE.md` inteiro.

## HANDOFF — FASE 8
```
- Data / agente:
- Status final:
- O que foi feito:
- O que ficou pendente:
- Decisões tomadas (e por quê):
- Próximo agente deve saber:
```
