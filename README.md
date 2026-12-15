# Film Room

Relatório de scouting automático para jogos da NFL: mostra a chance de vitória de cada time, explica o porquê
da previsão, o que decidiu os jogos já disputados e onde cada ataque encontra espaço (mapas de calor de passes,
rotas e receptores).

**Site no ar: https://vinicius-hub8.github.io/Film_Room/**

O site é feito em React e é atualizado todo dia sozinho pelo GitHub Actions.

## O que o app tem

- **Jogos da semana**: previsão de cada jogo, resultado real e selo de acerto, por temporada e por semana.
- **Detalhe do jogo**: placar, por que o modelo previu aquilo (fatores em pontos percentuais), lesões, o que decidiu
  o jogo depois de disputado e como cada ataque funciona (zonas do campo e rotas).
- **Comparar times**: escolha dois times quaisquer e veja como o modelo os enfrentaria hoje.
- **Desempenho do modelo**: testes em temporadas passadas, com margem de erro, calibração e o quanto cada parte do
  modelo realmente acrescenta.
- **Atualização automática**: a página busca dados novos sozinha a cada 5 minutos (quando a aba está aberta), mostra
  no rodapé quando os dados foram atualizados, avisa se eles ficarem velhos demais e tem o botão "Atualizar agora".
- **Botão Voltar**: fica fixo no alto da página de um jogo (e repetido no fim), e volta para a semana certa mesmo
  quando a pessoa entrou direto por um link. Vindo da aba Desempenho, a lista de jogos oferece voltar para lá.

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

## O que os testes mostram

Tudo é teste fora da amostra: o modelo de cada temporada é treinado só com as anteriores, e as diferenças vêm com
margem de erro de 95% (bootstrap pareado, sorteando semanas inteiras de jogos: jogos da mesma semana se parecem, e
sortear jogos soltos deixaria o intervalo estreito demais; na prática, os dois jeitos deram quase o mesmo resultado). Quem quiser reproduzir: `python scripts/atualizar.py` gera o
`web/public/avaliacao.json`, e o notebook `05_avaliacao` mostra as tabelas e o passo a passo. Números de dezembro de
2026 (o site mostra os atuais):

**Quanto Elo, forma e descanso acrescentam à linha** (2.628 jogos, 2016 a 2025):

| Modelo | Acerto | Erro (log-loss) | Contra só a linha |
|---|---|---|---|
| Sempre a casa | 54,6% | 0,690 | pior |
| Sem a linha de aposta (Elo, forma, descanso) | 64,3% | 0,632 | pior |
| **Só a linha de aposta** | 66,5% | 0,608 | referência |
| Modelo completo | 66,7% | 0,609 | igual (+0,0010; margem de −0,0002 a +0,0023) |
| Chance implícita nas odds | 66,7% | 0,609 | igual |

**O EPA e as lesões ajudam?** (2.087 jogos, 2018 a 2025, mesmo treino para todos):

| Modelo | Acerto | Erro (log-loss) | Contra só a linha |
|---|---|---|---|
| Só a linha | 66,4% | 0,609 | referência |
| Linha + EPA dos confrontos | 66,5% | 0,610 | igual |
| Linha + lesões | 66,3% | 0,612 | **pior** |
| Linha + EPA + lesões | 66,9% | 0,613 | **pior** |
| EPA + lesões, sem a linha | 63,9% | 0,643 | pior |

Em português claro: **o modelo anda junto com a linha de aposta, não a supera**, e acrescentar o EPA ou as lesões à
linha não ajuda (as lesões até pioram, porque o modelo aprende ruído). O valor do app está em explicar de onde vem
cada probabilidade e em dizer com honestidade o quanto ela vale. As probabilidades são bem calibradas (a média prevista
para a casa, 54,6%, é igual à taxa real).

Outros testes que não mudaram o modelo:

- **Parâmetros do Elo**: buscados só com jogos até 2015 (`ajustar_elo`). K=20 e vantagem de casa de 48 pontos saíram
  como os melhores, e mexer na regressão à média entre temporadas (0,33 para 0,5) não mudou nada fora da amostra.
  Os parâmetros ficaram como estavam.
- **Filtro de garbage time** (jogadas de jogo decidido, `filtros.py`): não melhorou a segunda leitura (log-loss de
  0,6428 para 0,6433) nem a estabilidade do ranking de forças e fraquezas. Fica desligado.
- **EPA ajustado pelo adversário dentro do modelo** (`tabela_jogos(ajustar=True)`): desconta, do EPA de cada jogo,
  o que o adversário costumava ceder ou render antes daquele jogo. Também não ajudou: sem a linha, o log-loss foi de
  0,6428 para 0,6435, e com a linha, de 0,6101 para 0,6099, os dois dentro da margem de erro. Fica desligado.

## Forças e fraquezas de cada time

O `perfil.py` ranqueia cada time por situação (passe com play action, contra blitz, no 3º down etc.). Numa temporada
cada situação tem poucas dezenas de jogadas, então o EPA bruto é muito ruído. Por isso:

- o EPA é **ajustado pelo adversário** e **encolhido para a média** (regressão ridge, com a força do encolhimento
  escolhida por validação cruzada em blocos de jogos inteiros);
- cada item tem um **nível de confiança** (chance de a diferença para a média da liga ser real), e só vira força ou
  fraqueza quem está no topo, ou no fim, do ranking **e** tem pelo menos 75% de confiança.

Cortando cada temporada em semanas pares e ímpares, o ranking se repete só em parte (correlação média de 0,31). Dos
times que o ranking põe entre os 8 melhores, 68% continuam na metade de cima na outra parte da temporada; com a regra
de confiança, 73% (nas fraquezas, de 65% para 70%). O acaso daria 50%. O ganho é modesto, mas consistente.

## Dados

[nflverse](https://github.com/nflverse) (play-by-play, snaps, lesões, calendário e linhas de aposta) e charting da FTN
(play action, motion, blitz, a partir de 2022), lidos com `nflreadpy`. Os arquivos baixados ficam em `data/`, fora do
Git.

## Estrutura

```
src/film_room/   lógica em Python: dados, modelos, perfis, rotas, avaliação e geração dos JSON
scripts/         atualizar.py: gera todos os arquivos que o site lê (web/public)
tests/           testes do Fator Casa (Elo, features e backtest sem vazamento), do modelo, da avaliação, do perfil,
                 do EPA ajustado, do calendário e do horário (pytest)
notebooks/       exploração com conclusões (01 a 03), geração manual de dados (04) e avaliação dos modelos (05)
web/             site em React + Vite
.github/         atualização dos dados (diária e rápida), deploy no GitHub Pages, testes e Dependabot
```

## Como rodar

Dados e modelos (Python 3.12):

```bash
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
python scripts/atualizar.py            # gera os JSON em web/public (leva alguns minutos)
ruff check .                            # lint
pytest                                  # testes
```

Notebooks (opcional, não é usado pela atualização automática):

```bash
pip install -r requirements-notebooks.txt
jupyter lab                             # notebooks em notebooks/
```

Os `requirements*.txt` usam faixas de versão (por exemplo `pandas>=2.2,<4`): aceitam atualizações compatíveis e
barram saltos de versão maior, que poderiam quebrar a atualização diária sem aviso.

Site:

```bash
cd web
npm ci
npm run dev       # servidor local
npm run lint
npm test          # cores dos times, navegação, atualização automática e o app inteiro
npm run build     # saída em web/dist
```

As cores dos times são ajustadas em `times.js` para dar pelo menos 3:1 de contraste (mínimo da WCAG para elementos
gráficos) com o fundo claro e com o escuro: várias cores oficiais (SEA, NE, CLE...) somem no tema escuro, e outras
(NO, PIT) são claras demais para o branco. O tom é mantido, e um teste confere as 32 cores.

## Automação

Os dados são atualizados pelo GitHub Actions (`atualizar.yml`), em dois ritmos:

- **Completa, todo dia às 06:00 de Brasília:** refaz tudo (jogos, histórico, avaliação dos modelos, perfis, zonas e
  rotas) e publica o site.
- **Rápida, a cada 3 horas:** atualiza só os jogos e placares (`python scripts/atualizar.py --rapido`, cerca de 1
  minuto). Só age de 1º de setembro a 20 de fevereiro, só publica o site se algum dado mudou, e fora da temporada
  encerra na hora.

Como ela foi pensada para não parar sozinha:

- **Se uma etapa falhar, as outras continuam valendo.** O que deu certo é salvo e publicado, e o job fica vermelho no
  fim para você ver que algo precisa de atenção. Antes, uma única falha impedia de salvar e publicar tudo.
- **Todo dia o arquivo `web/public/ultima-atualizacao.json` muda** (data, modo e etapas que falharam). Isso mantém o
  repositório ativo: o GitHub desativa workflows agendados em repositórios públicos depois de 60 dias sem atividade, e
  na entressafra os dados quase não mudam.
- O site mostra essa data no rodapé e avisa quando ela passa de 2 dias.
- Também roda na mão (aba Actions, escolhendo o modo) e republica o site quando há mudança em `web/`, `src/` ou
  `scripts/`.

O `testes.yml` roda `ruff` e `pytest` (Python) e o lint, os testes e o build do site em cada pull request e push. O
`dependabot.yml` abre pull requests mensais de atualização das dependências.

Se a atualização parar, confira nesta ordem:

1. Aba **Actions**: o workflow "Atualizar dados e publicar o site" está ativo (não "disabled")? Se estiver
   desativado, clique em "Enable workflow".
2. **Settings, Pages**: a fonte (Source) precisa ser "GitHub Actions".
3. Se a branch `main` exige pull request, o bot não consegue salvar os dados: libere o bot na regra de proteção.
4. Rode na mão (**Run workflow**, modo completo) e leia o log: o `atualizar.py` diz qual etapa falhou.

(O horário do agendamento é UTC, e o GitHub pode atrasar execuções agendadas em horários de muita carga.)

## Notebooks

Antes de commitar um notebook, limpe os resultados com `nbstripout notebooks/*.ipynb` (ou
`nbstripout --install` uma vez, para fazer isso sozinho). Assim o repositório não incha com gráficos e tabelas.

## Limitações

- Com 2.087 jogos nos testes de EPA e lesões, só se detectam diferenças de uns 0,003 no log-loss. Um ganho real menor
  que isso não apareceria, e as margens de erro tratam as temporadas como parecidas entre si.
- O ajuste pelo adversário vale para as forças e fraquezas. Testei dentro do modelo e não ajudou, então o EPA que
  alimenta a segunda leitura continua sendo a média bruta dos jogos anteriores.
- O charting da FTN só existe desde 2022, então as forças e fraquezas ligadas a play action, motion e blitz têm menos
  histórico para validar.
- Play action e motion rendem mais EPA nos notebooks, mas isso é associação: os times os usam em situações escolhidas.

## Licença

MIT. Veja o arquivo `LICENSE`.
