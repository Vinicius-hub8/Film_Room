import pandas as pd
import nflreadpy as nfl
from film_room.data import DATA_DIR


def stats_por_time_jogo(ano: int, forcar: bool = False) -> pd.DataFrame:
    """Uma linha por time e jogo (temporada regular) com EPA de ataque e defesa.

    Use forcar=True na temporada em andamento para baixar de novo e pegar as semanas novas.
    """
    cache = DATA_DIR / f"stats_time_jogo_{ano}.parquet"
    if cache.exists() and not forcar:
        return pd.read_parquet(cache)

    pbp = nfl.load_pbp([ano]).to_pandas()
    pbp = pbp[pbp["season_type"] == "REG"]
    pbp = pbp[(pbp["pass"] == 1) | (pbp["rush"] == 1)].dropna(subset=["epa"])

    passe = pbp[pbp["pass"] == 1]
    corrida = pbp[pbp["rush"] == 1]

    def media(d, coluna_time, nome):
        s = d.groupby(["game_id", coluna_time])["epa"].mean()
        s.index.names = ["game_id", "time"]
        return s.rename(nome)

    tab = pd.concat([
        media(passe, "posteam", "ataque_passe"),
        media(corrida, "posteam", "ataque_corrida"),
        media(passe, "defteam", "defesa_passe"),
        media(corrida, "defteam", "defesa_corrida"),
    ], axis=1).reset_index()

    semana = pbp.groupby("game_id")["week"].first()
    tab["semana"] = tab["game_id"].map(semana)
    tab["temporada"] = ano
    tab.to_parquet(cache)
    return tab


METRICAS = ["ataque_passe", "ataque_corrida", "defesa_passe", "defesa_corrida"]
MIN_JOGOS = 3  # jogos anteriores mínimos de cada time para o jogo entrar no modelo


def medias_acumuladas(stats: pd.DataFrame) -> pd.DataFrame:
    """Média de cada métrica usando SÓ os jogos anteriores do time na temporada.

    O shift(1) é o que evita vazamento: a média de um jogo nunca inclui o próprio jogo.
    """
    s = stats.sort_values(["time", "temporada", "semana"]).copy()
    g = s.groupby(["time", "temporada"])
    for m in METRICAS:
        s[m] = g[m].transform(lambda x: x.expanding().mean().shift(1))
    s["jogos_anteriores"] = g.cumcount()
    return s[["game_id", "time", "jogos_anteriores"] + METRICAS]


def tabela_jogos(anos) -> pd.DataFrame:
    """Uma linha por jogo: médias pré-jogo de casa e fora + resultado (margem e vitória)."""
    stats = pd.concat([stats_por_time_jogo(a) for a in anos], ignore_index=True)
    feats = medias_acumuladas(stats)

    jogos = nfl.load_schedules(list(anos)).to_pandas()
    jogos = jogos[(jogos["game_type"] == "REG") & jogos["home_score"].notna()]
    jogos = jogos[["game_id", "season", "week", "home_team", "away_team",
                   "home_score", "away_score"]]

    casa = feats.add_prefix("casa_").rename(columns={"casa_game_id": "game_id", "casa_time": "home_team"})
    fora = feats.add_prefix("fora_").rename(columns={"fora_game_id": "game_id", "fora_time": "away_team"})
    t = jogos.merge(casa, on=["game_id", "home_team"]).merge(fora, on=["game_id", "away_team"])

    t = t[(t["casa_jogos_anteriores"] >= MIN_JOGOS) & (t["fora_jogos_anteriores"] >= MIN_JOGOS)]
    t["margem"] = t["home_score"] - t["away_score"]
    t["venceu_casa"] = (t["margem"] > 0).astype(int)
    return t.reset_index(drop=True)
