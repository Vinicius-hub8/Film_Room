"""Filtros de jogadas usados nas análises de EPA."""
import pandas as pd

WP_MIN = 0.05  # abaixo disso o jogo já está decidido contra o time com a bola
WP_MAX = 0.95  # acima disso, decidido a favor


def sem_garbage_time(df: pd.DataFrame, wp_min: float = WP_MIN, wp_max: float = WP_MAX) -> pd.DataFrame:
    """Tira as jogadas de jogo decidido e as que não são jogadas de verdade (ajoelhada e spike).

    "Jogo decidido" é quando a chance de vitória (wp, do nflverse) está abaixo de 5% ou acima de 95%:
    nessa fase o time que está ganhando corre para gastar o relógio e o que está perdendo faz passes
    de desespero, o que distorce o EPA de ataque e de defesa.
    """
    manter = pd.Series(True, index=df.index)
    if "wp" in df.columns:
        manter &= df["wp"].between(wp_min, wp_max)
    for coluna in ("qb_kneel", "qb_spike"):
        if coluna in df.columns:
            manter &= df[coluna].fillna(0) != 1
    return df[manter]
