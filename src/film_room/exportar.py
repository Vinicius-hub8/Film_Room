"""Gera o JSON de previsões (todos os confrontos) que o app React lê."""
import json
from itertools import permutations
from pathlib import Path

import pandas as pd

from film_room import fatorcasa as fc
from film_room.data import carregar_temporada
from film_room.jogos import METRICAS, mistura_com_anterior, stats_por_time_jogo, tabela_jogos
from film_room.modelo import FEATURES, adicionar_confrontos, contribuicoes, pontos_percentuais, treinar
from film_room.lesoes import boletim, features_de_boletim, semanas_com_boletim
from film_room.perfil import perfil, ranking_da_liga


def medias_da_temporada(ano: int) -> pd.DataFrame:
    """Média de cada time na temporada até agora, misturada com a média da temporada anterior."""
    s = stats_por_time_jogo(ano)
    g = s.groupby("time")
    atual = g[METRICAS].mean()
    n = g.size()
    anterior = stats_por_time_jogo(ano - 1).groupby("time")[METRICAS].mean().reindex(atual.index)
    out = atual.copy()
    for m in METRICAS:
        out[m] = mistura_com_anterior(atual[m].values, n.values, anterior[m].values)
    return out


def gerar_previsoes(anos_treino, ano_atual: int, destino: str) -> dict:
    """Previsão de todos os confrontos casa x fora com o modelo do Fator Casa (sem linha de aposta).

    Para dois times quaisquer não existe linha de aposta, então vale a versão do modelo que usa só
    Elo, pontos dos últimos 5 jogos e descanso (considerado igual). Os números de EPA de cada time
    vão junto para a tela mostrar "o que o modelo de confrontos vê".
    """
    stats_por_time_jogo(ano_atual, forcar=True)
    medias = medias_da_temporada(ano_atual)

    jogos = fc.carregar_jogos(ano_atual)
    S = fc.construir(jogos)
    t = S["tabela"].dropna(subset=fc.FEATS_BASE)
    modelo = fc._modelo().fit(t[fc.FEATS_BASE], t["home_win"])
    k = fc.calibrar_k(S)

    times = sorted(medias.index)
    u, elo = S["ultimos"], S["elo"]
    pares = [(c, f) for c, f in permutations(times, 2) if c in elo and f in elo]
    X = pd.DataFrame([{
        "dif_elo": elo[c] - elo[f],
        "dif_pf": u.loc[c, "pf"] - u.loc[f, "pf"],
        "dif_pa": u.loc[c, "pa"] - u.loc[f, "pa"],
        "dif_rest": 0.0,
    } for c, f in pares])
    p0, prob, pontos = fc.pontos_percentuais(modelo, X, fc.FEATS_BASE)

    previsoes = {}
    for i, (c, f) in enumerate(pares):
        previsoes[f"{c}_{f}"] = {
            "modelo": "fatorcasa",
            "com_linha": False,
            "prob_casa": round(float(prob[i]), 3),
            "base": round(p0, 3),
            "margem": round(float(k * fc._z(prob[i])), 1),
            "pontos": {n: round(float(pontos[i, j]), 1) for j, n in enumerate(fc.FEATS_BASE)},
            "entradas": {
                "linha": None,
                "elo_casa": round(float(elo[c]), 0), "elo_fora": round(float(elo[f]), 0),
                "pf_casa": round(float(u.loc[c, "pf"]), 1), "pf_fora": round(float(u.loc[f, "pf"]), 1),
                "pa_casa": round(float(u.loc[c, "pa"]), 1), "pa_fora": round(float(u.loc[f, "pa"]), 1),
                "descanso_casa": None, "descanso_fora": None,
            },
            "mercado": None,
        }

    # EPA de cada time (médias da temporada misturadas com a anterior e fase recente)
    posicao = pd.DataFrame(index=medias.index)
    for m in METRICAS:
        posicao[m] = medias[m].rank(ascending=not m.startswith("ataque"), method="min").astype(int)
    atuais = stats_por_time_jogo(ano_atual)

    def numeros(time):
        ult = atuais[atuais["time"] == time].sort_values("semana").tail(4)
        return {
            m: {"valor": round(float(medias.loc[time, m]), 3), "posicao": int(posicao.loc[time, m]),
                "recente": round(float(ult[m].mean()), 3) if len(ult) >= 3 else None}
            for m in METRICAS
        }

    saida = {
        "temporada": ano_atual,
        "times": times,
        "numeros": {t_: numeros(t_) for t_ in medias.index},
        "previsoes": previsoes,
    }
    Path(destino).write_text(json.dumps(saida, ensure_ascii=False), encoding="utf-8")
    return saida


def gerar_perfis(ano: int, destino: str, por_lado: int = 4) -> dict:
    """Forças e fraquezas de cada time (do perfil.py) em JSON, para o app mostrar junto da previsão."""
    df = carregar_temporada(ano, forcar=True)
    colunas = ["lado", "metrica", "epa", "epa_bruto", "liga", "rank", "n_times", "jogadas", "confianca"]
    ranking = ranking_da_liga(df)  # a liga inteira é calculada uma vez só
    perfis = {}
    for time in sorted(df["posteam"].dropna().unique()):
        t = perfil(df, time, ranking=ranking)
        fortes = t[t["classe"] == "FORÇA"].sort_values("rank").head(por_lado)
        fracos = t[t["classe"] == "FRAQUEZA"].sort_values("rank", ascending=False).head(por_lado)
        perfis[time] = {
            "forcas": fortes[colunas].round(3).to_dict("records"),
            "fraquezas": fracos[colunas].round(3).to_dict("records"),
        }
    saida = {"temporada": ano, "perfis": perfis}
    Path(destino).write_text(json.dumps(saida, ensure_ascii=False), encoding="utf-8")
    return saida
