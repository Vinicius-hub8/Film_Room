"""Carrega play-by-play e charting da FTN, com cache local em parquet (data/)."""
from pathlib import Path
import pandas as pd
import nflreadpy as nfl

DATA_DIR = Path(__file__).resolve().parents[2] / "data"
DATA_DIR.mkdir(exist_ok=True)

COLUNAS_FTN = ["nflverse_game_id", "nflverse_play_id", "is_motion",
               "is_play_action", "is_screen_pass", "n_blitzers"]


def carregar_temporada(ano: int, forcar: bool = False) -> pd.DataFrame:
    """Play-by-play (só passe/corrida com EPA) já unido ao charting da FTN.

    Use forcar=True na temporada em andamento para ignorar o cache e pegar as semanas novas.
    """
    cache = DATA_DIR / f"jogadas_{ano}.parquet"
    if cache.exists() and not forcar:
        return pd.read_parquet(cache)

    pbp = nfl.load_pbp([ano]).to_pandas()
    pbp = pbp[(pbp["pass"] == 1) | (pbp["rush"] == 1)].dropna(subset=["epa"])

    if ano >= 2022:  # FTN só existe a partir de 2022
        ftn = nfl.load_ftn_charting([ano]).to_pandas()[COLUNAS_FTN]
        pbp = pbp.merge(ftn, left_on=["game_id", "play_id"],
                        right_on=["nflverse_game_id", "nflverse_play_id"], how="left")

    pbp.to_parquet(cache)
    return pbp


def carregar_temporadas(anos) -> pd.DataFrame:
    return pd.concat([carregar_temporada(a) for a in anos], ignore_index=True)
