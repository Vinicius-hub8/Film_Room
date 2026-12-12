"""Jogos da temporada por semana, com previsão antes do jogo e explicação depois dele."""
import json
from pathlib import Path

import nflreadpy as nfl
import numpy as np
import pandas as pd

from film_room import fatorcasa as fc
from film_room.horario import para_brasilia
from film_room.data import DATA_DIR
from film_room.lesoes import boletim, detalhes, features_de_boletim, semanas_com_boletim
from film_room.jogos import METRICAS, mistura_com_anterior, stats_por_time_jogo, tabela_jogos
from film_room.modelo import FEATURES, adicionar_confrontos, contribuicoes, pontos_percentuais, treinar


def resumo_jogos(ano: int, forcar: bool = False) -> pd.DataFrame:
    """Estatísticas de cada time em cada jogo (EPA, viradas, sacks, terceiros downs, explosivas)."""
    cache = DATA_DIR / f"resumo_jogos_{ano}.parquet"
    if cache.exists() and not forcar:
        return pd.read_parquet(cache)

    pbp = nfl.load_pbp([ano]).to_pandas()
    pbp = pbp[pbp["season_type"].isin(["REG", "POST"])]  # temporada regular e playoffs
    pbp = pbp[(pbp["pass"] == 1) | (pbp["rush"] == 1)].dropna(subset=["epa"]).copy()
    pbp["explosiva"] = (
        ((pbp["pass"] == 1) & (pbp["sack"] != 1) & (pbp["yards_gained"] >= 20))
        | ((pbp["rush"] == 1) & (pbp["yards_gained"] >= 10))
    ).astype(int)
    pbp["virada"] = ((pbp["interception"] == 1) | (pbp["fumble_lost"] == 1)).astype(int)

    linhas = []
    for (jogo, time), g in pbp.groupby(["game_id", "posteam"]):
        conv = int(g["third_down_converted"].sum())
        falhou = int(g["third_down_failed"].sum())
        linhas.append({
            "game_id": jogo,
            "time": time,
            "passe_epa": float(g.loc[g["pass"] == 1, "epa"].mean()),
            "corrida_epa": float(g.loc[g["rush"] == 1, "epa"].mean()),
            "viradas": int(g["virada"].sum()),
            "sacks": int((g["sack"] == 1).sum()),
            "terc_conv": conv,
            "terc_tent": conv + falhou,
            "explosivas": int(g["explosiva"].sum()),
            "jardas": int(g["yards_gained"].sum()),
        })
    tab = pd.DataFrame(linhas)
    tab.to_parquet(cache)
    return tab


# (id, coluna, sinal): sinal +1 = quanto maior, melhor; -1 = quanto menor, melhor
CRITERIOS = [
    ("passe", "passe_epa", +1),
    ("corrida", "corrida_epa", +1),
    ("viradas", "viradas", -1),
    ("sacks", "sacks", -1),
    ("terceiros", "terc_pct", +1),
    ("explosivas", "explosivas", +1),
]
Z_MINIMO = 0.4  # vantagem mínima (em desvios-padrão de um jogo típico) para virar motivo


def _com_pct(resumo: pd.DataFrame) -> pd.DataFrame:
    r = resumo.copy()
    r["terc_pct"] = np.where(r["terc_tent"] > 0, r["terc_conv"] / r["terc_tent"].clip(lower=1), 0.0)
    return r


def _desvios(resumo: pd.DataFrame, jogos: pd.DataFrame) -> dict:
    """Desvio-padrão da diferença casa menos fora em cada critério, nos jogos já disputados."""
    r = _com_pct(resumo).set_index(["game_id", "time"])
    desv = {}
    for id_, col, _ in CRITERIOS:
        difs = []
        for j in jogos.itertuples():
            if (j.game_id, j.home_team) in r.index and (j.game_id, j.away_team) in r.index:
                difs.append(r.loc[(j.game_id, j.home_team), col] - r.loc[(j.game_id, j.away_team), col])
        desv[id_] = float(np.std(difs)) or 1.0
    return desv


def _pos_jogo(j, res_casa, res_fora, desv, previsao) -> dict:
    margem = int(j.home_score - j.away_score)
    resumo = {
        "casa": {k: _num(v) for k, v in res_casa.items() if k not in ("game_id", "time")},
        "fora": {k: _num(v) for k, v in res_fora.items() if k not in ("game_id", "time")},
    }
    if margem == 0:
        return {"vencedor": None, "margem": 0, "motivos": [], "resumo": resumo, "previsao_acertou": None}

    casa_ganhou = margem > 0
    v, l = (res_casa, res_fora) if casa_ganhou else (res_fora, res_casa)
    motivos = []
    for id_, col, sinal in CRITERIOS:
        adv = sinal * (v[col] - l[col])
        z = adv / desv[id_]
        if z >= Z_MINIMO:
            m = {"tipo": id_, "z": round(float(z), 2), "vencedor": _num(v[col]), "perdedor": _num(l[col])}
            if id_ == "terceiros":
                m.update({"conv_v": int(v["terc_conv"]), "tent_v": int(v["terc_tent"]),
                          "conv_l": int(l["terc_conv"]), "tent_l": int(l["terc_tent"])})
            motivos.append(m)
    motivos.sort(key=lambda m: -m["z"])

    acertou = None
    if previsao is not None:
        acertou = bool((previsao["prob_casa"] >= 0.5) == casa_ganhou)
    return {
        "vencedor": j.home_team if casa_ganhou else j.away_team,
        "margem": abs(margem),
        "motivos": motivos[:3],
        "resumo": resumo,
        "previsao_acertou": acertou,
    }


def _num(v):
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, (np.floating, float)):
        return round(float(v), 3)
    return v


def gerar_semanas(anos_treino, ano: int, destino: str) -> dict:
    """Gera o JSON com todos os jogos da temporada `ano`.

    O modelo é treinado só com `anos_treino` (sem o ano atual), então a previsão de um jogo
    já disputado usa apenas o que se sabia antes dele: nunca vê o resultado.
    """
    anos_treino = [a for a in anos_treino if a != ano]
    clf, reg = treinar(tabela_jogos(anos_treino))

    stats = stats_por_time_jogo(ano, forcar=True)
    resumo = resumo_jogos(ano, forcar=True)
    resumo_idx = _com_pct(resumo).set_index(["game_id", "time"])

    b = boletim([ano])
    fl = features_de_boletim(b).set_index(["semana", "time"])
    semanas_boletim = {w for (_, w) in semanas_com_boletim([ano])}

    def lesoes_do_time(semana, time):
        zero = {"qb_fora": 0.0, "les_ataque": 0.0, "les_defesa": 0.0}
        # Mesmo com o boletim ainda parcial, quem já foi confirmado como Fora ou Provável desfalque conta.
        if (semana, time) not in fl.index:
            return zero
        r = fl.loc[(semana, time)]
        return {k: float(r[k]) for k in zero}

    cal = nfl.load_schedules([ano]).to_pandas()
    cal = cal.sort_values(["week", "gameday", "gametime"]).reset_index(drop=True)  # inclui playoffs
    jogados = cal[(cal["home_score"].notna()) & (cal["game_type"] == "REG")]  # o desvio padrão usa só a temporada regular
    desv = _desvios(resumo, jogados)

    # Médias da temporada anterior (fechada): ponto de partida do time antes de ter jogos suficientes.
    anteriores = stats_por_time_jogo(ano - 1).groupby("time")[METRICAS].mean()

    def medias_antes(time, semana):
        s = stats[(stats["time"] == time) & (stats["semana"] < semana)]
        n = len(s)
        atual = s[METRICAS].mean() if n else pd.Series(np.nan, index=METRICAS)
        prev = anteriores.loc[time] if time in anteriores.index else pd.Series(np.nan, index=METRICAS)
        misto = mistura_com_anterior(atual.values, n, prev.values)
        return n, pd.Series(misto, index=METRICAS)

    # Modelo principal: o do Fator Casa (linha de aposta, Elo, forma e descanso)
    jogos_fc = fc.carregar_jogos(ano)
    previsoes_fc = fc.previsoes_temporada(jogos_fc, fc.construir(jogos_fc), ano)

    times = sorted(set(cal["home_team"]) | set(cal["away_team"]))
    cache_ranking = {}

    def ranking_da_semana(semana):
        """Médias que o modelo usa para os 32 times antes da semana, e a posição de cada um."""
        if semana not in cache_ranking:
            tab = pd.DataFrame({t: medias_antes(t, semana)[1] for t in times}).T
            pos = pd.DataFrame(index=tab.index)
            for m in METRICAS:
                pos[m] = tab[m].rank(ascending=not m.startswith("ataque"), method="min")
            cache_ranking[semana] = (tab, pos)
        return cache_ranking[semana]

    def numeros_do_time(semana, time):
        tab, pos = ranking_da_semana(semana)
        ult = stats[(stats["time"] == time) & (stats["semana"] < semana)].sort_values("semana").tail(4)
        out = {}
        for m in METRICAS:
            out[m] = {"valor": round(float(tab.loc[time, m]), 3), "posicao": int(pos.loc[time, m]),
                      "recente": round(float(ult[m].mean()), 3) if len(ult) >= 3 else None}
        return out

    saida_jogos = []
    for j in cal.itertuples():
        nc, mc = medias_antes(j.home_team, j.week)
        nf, mf = medias_antes(j.away_team, j.week)

        confrontos, motivo_sem = None, None
        if not (mc.isna().any() or mf.isna().any()):
            linha = {f"casa_{m}": mc[m] for m in METRICAS}
            linha.update({f"fora_{m}": mf[m] for m in METRICAS})
            linha.update({f"casa_{k}": v for k, v in lesoes_do_time(j.week, j.home_team).items()})
            linha.update({f"fora_{k}": v for k, v in lesoes_do_time(j.week, j.away_team).items()})
            X = adicionar_confrontos(pd.DataFrame([linha]))[FEATURES]
            contrib = contribuicoes(clf, X)[0]
            p0, pf, pp = pontos_percentuais(clf, X)
            confrontos = {
                "prob_casa": round(float(clf.predict_proba(X)[0, 1]), 3),
                "base": round(p0, 3),
                "margem": round(float(reg.predict(X)[0]), 1),
                "fatores": {f: round(float(contrib[k]), 3) for k, f in enumerate(FEATURES)},
                "pontos": {f: round(float(pp[0, k]), 1) for k, f in enumerate(FEATURES)},
                "numeros": {
                    "casa": numeros_do_time(int(j.week), j.home_team),
                    "fora": numeros_do_time(int(j.week), j.away_team),
                },
            }
        else:
            motivo_sem = None
        previsao = previsoes_fc.get(j.game_id)
        if previsao is None:
            motivo_sem = "Sem dados suficientes de um dos times para prever este jogo."

        finalizado = not pd.isna(j.home_score)
        data_br, hora_br = para_brasilia(j.gameday, None if pd.isna(j.gametime) else j.gametime)
        item = {
            "id": j.game_id,
            "semana": int(j.week),
            "tipo": j.game_type,
            "neutro": j.location == "Neutral",
            "data": data_br,
            "hora": hora_br,
            "casa": j.home_team,
            "fora": j.away_team,
            "finalizado": bool(finalizado),
            "placar": {"casa": int(j.home_score), "fora": int(j.away_score)} if finalizado else None,
            "previsao": previsao,
            "confrontos": confrontos,
            "motivo_sem_previsao": motivo_sem,
            "lesoes": {
                "disponivel": int(j.week) in semanas_boletim,
                "casa": detalhes(b, ano, int(j.week), j.home_team, treino=int(j.week) not in semanas_boletim),
                "fora": detalhes(b, ano, int(j.week), j.away_team, treino=int(j.week) not in semanas_boletim),
            },
            "pos_jogo": None,
        }
        if finalizado and (j.game_id, j.home_team) in resumo_idx.index and (j.game_id, j.away_team) in resumo_idx.index:
            rc = resumo_idx.loc[(j.game_id, j.home_team)]
            rf = resumo_idx.loc[(j.game_id, j.away_team)]
            item["pos_jogo"] = _pos_jogo(j, rc, rf, desv, previsao)
        if finalizado and previsao is not None and j.home_score != j.away_score:
            item["acertou"] = bool((previsao["prob_casa"] >= 0.5) == (j.home_score > j.away_score))
        else:
            item["acertou"] = None
        saida_jogos.append(item)

    abertas = [g["semana"] for g in saida_jogos if not g["finalizado"]]
    semana_atual = min(abertas) if abertas else max(g["semana"] for g in saida_jogos)
    saida = {
        "temporada": ano,
        "treino": [min(anos_treino), max(anos_treino)],
        "semana_atual": int(semana_atual),
        "jogos": saida_jogos,
    }
    Path(destino).write_text(json.dumps(saida, ensure_ascii=False), encoding="utf-8")
    return saida
