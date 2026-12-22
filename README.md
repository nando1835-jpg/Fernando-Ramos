# Equilíbrio 💛

Um jogo de Tetris com temática de saúde mental, feito com HTML, CSS e JavaScript puros — sem dependências.

## Como jogar

Abre `index.html` num browser. Não é necessária instalação.

### Controlos

- ← → ou A/D: mover a peça
- ↓ ou S: descida suave
- ↑ ou W: rodar a peça
- Espaço: queda imediata
- C ou Shift: guardar peça (hold)
- G: ativar/desativar a sombra
- P ou Esc: pausa

### Mecânicas

- **Energia:** desgasta com o tempo e com cada peça colocada sem limpar linhas. Limpar linhas recupera energia. Sem energia, o jogo termina.
- **Estado mental:**
  - **Dia estável** (energia ≥ 50): a cada 10 linhas ativa o bónus **Fluxo de claridade**, que abranda o tempo durante 20s.
  - **Dia difícil** (energia < 50): os itens aparecem com mais frequência e limpar linhas recupera o dobro de energia.
- **Peças-item:** peças especiais identificadas com um ícone que aplicam um efeito ao serem colocadas:
  - 🧘 **Meditação:** abranda o tempo durante 15s
  - 📓 **Diário:** +30 de energia
  - 🤝 **Apoio:** limpa a linha mais baixa do tabuleiro
- **Sombra:** mostra onde a peça vai cair; pode ser desligada com G ou com o botão na interface.
