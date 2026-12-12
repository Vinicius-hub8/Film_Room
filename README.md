# Film Room

Relatório de scouting automático para jogos da NFL: mostra a chance de vitória de cada time, explica o porquê
da previsão, o que decidiu os jogos já disputados e onde cada ataque encontra espaço (mapas de calor de passes,
rotas e receptores).

O site é feito em React e é atualizado todo dia sozinho pelo GitHub Actions.

## O que o app tem

- **Jogos da semana**: previsão de cada jogo, resultado real e selo de acerto, por temporada e por semana.
- **Detalhe do jogo**: placar, por que o modelo previu aquilo (fatores em pontos percentuais), lesões, o que decidiu
  o jogo depois de disputado e como cada ataque funciona (zonas do campo e rotas).
- **Comparar times**: escolha dois times quaisquer e veja como o modelo os enfrentaria hoje.
- **Desempenho do modelo**: teste em temporadas passadas, com acertos e erros à mostra.

Os links guardam a tela, a temporada, a semana e o jogo (`#/jogos?t=2025&s=5&j=...`), então dá para compartilhar um
jogo específico e o botão "voltar" do navegador funciona.

## Como a previsão é feita

Há duas leituras de cada jogo:

1. **Modelo principal** (`fatorcasa.py`): regressão logística sobre cinco números do jogo: linha de aposta, diferença
   de Elo, de pontos feitos e sofridos nos últimos 5 jogos e de descanso. Cada número usa só jogos anteriores. Sem
   linha de aposta, usa a versão com os outros quatro.
2. **Segunda leitura** (`modelo.py`): regressão logística sobre os confrontos de EPA por jogada (ataque de um time
   contra a defesa do outro, em passe e em corrida) mais lesões (quarterback titular fora e desfalques de ataque e de
   defesa, ponderados pelos snaps de cada jogador). Ela explica o jogo em pontos percentuais por fator.

**Honestidade sobre o resultado:** o teste fora da amostra, de 2016 a 2025 (2.629 jogos), em que o modelo de cada
temporada é treinado só com as anteriores, deu 66,8% de acerto, contra 66,6% de quem escolhe sempre o favorito da
linha de aposta e 54,7% de quem chuta sempre a casa. Ou seja, o modelo anda junto com o mercado e não o supera: o
valor do app está em explicar de onde vem cada probabilidade. Os números ficam em `web/public/desempenho.json` e são
atualizados todo dia.

## Dados

[nflverse](https://github.com/nflverse) (play-by-play, snaps, lesões, calendário e linhas de aposta) e charting da FTN
(play action, motion, blitz, a partir de 2022), lidos com `nflreadpy`. Os arquivos baixados ficam em `data/`, fora do
Git.

## Estrutura

```
src/film_room/   lógica em Python: dados, modelos, perfis, rotas e geração dos JSON
scripts/         atualizar.py: gera todos os arquivos que o site lê (web/public)
tests/           testes do modelo e da conversão de horário (pytest)
notebooks/       exploração (01 a 03) e geração manual de dados (04)
web/             site em React + Vite
.github/         atualização diária dos dados, deploy no GitHub Pages e testes
```

## Como rodar

Dados e modelos (Python 3.12):

```bash
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
python scripts/atualizar.py            # gera os JSON em web/public (leva alguns minutos)
pytest                                  # testes
jupyter lab                             # notebooks em notebooks/
```

Site:

```bash
cd web
npm ci
npm run dev       # servidor local
npm run lint
npm run build     # saída em web/dist
```

## Automação

- `atualizar.yml`: todo dia às 06:00 de Brasília refaz os dados e publica o site no GitHub Pages. Também roda na mão
  (aba Actions) e quando há mudança em `web/`, `src/` ou `scripts/`.
- `testes.yml`: roda `pytest`, o lint e o build do site em cada pull request e push.

## Notebooks

Antes de commitar um notebook, limpe os resultados com `nbstripout notebooks/*.ipynb` (ou
`nbstripout --install` uma vez, para fazer isso sozinho). Assim o repositório não incha com gráficos e tabelas.
