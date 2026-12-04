# Film Room

Relatório de scouting automático para jogos da NFL: prevê o resultado provável,
explica o porquê e mostra pontos fortes e fracos de cada time, com mapas de calor
e diagramas 2D de motions.

Dados: [nflverse](https://github.com/nflverse) (play-by-play) e charting da FTN
(play action, motion, blitz), via `nflreadpy`.

## Fases
1. Dados e exploração (notebook 01)
2. Perfil automático de forças e fraquezas por time
3. Visuais: mapa de calor de alvos, motions, mapa de campo clicável
4. Modelo de previsão com explicação (SHAP)
5. Relatório final por jogo

## Como rodar
```bash
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
jupyter lab
```
Os dados são baixados e salvos em `data/` (fora do Git).
