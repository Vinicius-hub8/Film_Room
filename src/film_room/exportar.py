"""Gera o JSON de previsões (todos os confrontos) que o app React lê."""
import json
from itertools import permutations
from pathlib import Path

import pandas as pd

from film_room.data import carregar_temporada
from film_room.jogos import METRICAS, stats_por_time_jogo, tabela_jogos
from film_room.modelo import FEATURES, adicionar_confrontos, treinar
from film_room.perfil import perfil


def medias_da_temporada(ano: int) -> pd.DataFrame:
    """Média de cada time na temporada inteira (usada para prever confrontos futuros)."""
    return stats_por_time_jogo(ano).groupby("time")[METRICAS].mean()


def gerar_previsoes(anos_treino, ano_atual: int, destino: str) -> dict:
    """Treina com `anos_treino` e prevê todos os confrontos casa x fora com as médias de `ano_atual`.

    A temporada atual é baixada de novo a cada chamada, para incluir as semanas mais recentes.
    """
    stats_por_time_jogo(ano_atual, forcar=True)
    clf, reg = treinar(tabela_jogos(list(anos_treino)))
    medias = medias_da_temporada(ano_atual)

    linhas = []
    for casa, fora in permutations(medias.index, 2):
        linha = {"casa": casa, "fora": fora}
        for m in METRICAS:
            linha[f"casa_{m}"] = medias.loc[casa, m]
            linha[f"fora_{m}"] = medias.loc[fora, m]
        linhas.append(linha)
    jogos = adicionar_confrontos(pd.DataFrame(linhas))

    X = jogos[FEATURES]
    prob = clf.predict_proba(X)[:, 1]
    margem = reg.predict(X)
    z = clf.named_steps["standardscaler"].transform(X)
    contrib = z * clf.named_steps["logisticregression"].coef_[0]

    previsoes = {}
    for i, r in enumerate(jogos.itertuples()):
        previsoes[f"{r.casa}_{r.fora}"] = {
            "prob_casa": round(float(prob[i]), 3),
            "margem": round(float(margem[i]), 1),
            "fatores": {f: round(float(contrib[i, k]), 3) for k, f in enumerate(FEATURES)},
        }

    saida = {
        "temporada": ano_atual,
        "times": sorted(medias.index.tolist()),
        "previsoes": previsoes,
    }
    Path(destino).write_text(json.dumps(saida, ensure_ascii=False), encoding="utf-8")
    return saida


def gerar_perfis(ano: int, destino: str, por_lado: int = 4) -> dict:
    """Forças e fraquezas de cada time (do perfil.py) em JSON, para o app mostrar junto da previsão."""
    df = carregar_temporada(ano, forcar=True)
    colunas = ["lado", "metrica", "epa", "liga", "rank", "n_times", "jogadas"]
    perfis = {}
    for time in sorted(df["posteam"].dropna().unique()):
        t = perfil(df, time)
        fortes = t[t["classe"] == "FORÇA"].sort_values("rank").head(por_lado)
        fracos = t[t["classe"] == "FRAQUEZA"].sort_values("rank", ascending=False).head(por_lado)
        perfis[time] = {
            "forcas": fortes[colunas].round(3).to_dict("records"),
            "fraquezas": fracos[colunas].round(3).to_dict("records"),
        }
    saida = {"temporada": ano, "perfis": perfis}
    Path(destino).write_text(json.dumps(saida, ensure_ascii=False), encoding="utf-8")
    return saida
