"""Rotas por time e jogador: quantas vezes cada rota foi alvo e a porcentagem de passes completos.

Usa o play-by-play (quem foi o alvo e se completou) junto com os dados de participação do
nflverse, que informam a rota do jogador que recebeu o alvo. A rota só é conhecida quando o
passe foi direcionado a ele, então os números são sobre alvos, não sobre todas as rotas corridas.
"""
import json
from pathlib import Path

import nflreadpy as nfl
import pandas as pd


def _estatisticas(g: pd.DataFrame) -> dict:
    alvos = len(g)
    completos = int(g["completo"].sum())
    return {
        "alvos": int(alvos),
        "completos": completos,
        "pct": round(completos / alvos, 3),
        "epa": round(float(g["epa"].mean()), 3),
        "jardas": int(g["jardas"].sum()),
    }


def gerar_rotas(ano: int, destino: str, min_alvos_jogador: int = 5) -> dict:
    pbp = nfl.load_pbp([ano]).to_pandas()
    pbp = pbp[(pbp["season_type"] == "REG") & (pbp["pass"] == 1)]
    pbp = pbp.dropna(subset=["receiver_player_id", "posteam", "epa"])

    part = nfl.load_participation([ano]).to_pandas()[["nflverse_game_id", "play_id", "route"]]
    df = pbp.merge(part, left_on=["game_id", "play_id"], right_on=["nflverse_game_id", "play_id"], how="left")
    df = df[df["route"].fillna("") != ""].copy()

    df["completo"] = df["complete_pass"] == 1
    df["jardas"] = df["yards_gained"].where(df["completo"], 0)

    liga = {r: round(float(g["completo"].mean()), 3) for r, g in df.groupby("route")}

    times = {}
    for time, dt in df.groupby("posteam"):
        rotas = [{"rota": r, **_estatisticas(g)} for r, g in dt.groupby("route")]
        rotas.sort(key=lambda x: -x["alvos"])

        jogadores = []
        for (pid, nome), dj in dt.groupby(["receiver_player_id", "receiver_player_name"]):
            if len(dj) < min_alvos_jogador:
                continue
            rj = [{"rota": r, **_estatisticas(g)} for r, g in dj.groupby("route")]
            rj.sort(key=lambda x: -x["alvos"])
            jogadores.append({"id": pid, "nome": nome, **_estatisticas(dj), "rotas": rj})
        jogadores.sort(key=lambda x: -x["alvos"])

        times[time] = {"rotas": rotas, "jogadores": jogadores}

    saida = {"temporada": ano, "liga": liga, "times": times}
    Path(destino).write_text(json.dumps(saida, ensure_ascii=False), encoding="utf-8")
    return saida
