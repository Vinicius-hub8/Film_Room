"""Lesões: quanto cada time está desfalcado em um jogo, a partir do boletim semanal da NFL.

Para cada jogador que aparece como Out ou Doubtful, a importância dele é a média de snaps
(% das jogadas em campo) nos últimos 6 jogos ANTES daquela semana. Assim um titular pesa
muito e um reserva quase nada, sem usar nenhuma informação do futuro.
"""
import nflreadpy as nfl
import pandas as pd

POS_ATAQUE = {"RB", "FB", "WR", "TE", "T", "G", "C", "OL", "OT", "OG"}
POS_DEFESA = {"DE", "DT", "NT", "DL", "LB", "ILB", "OLB", "MLB", "CB", "S", "SS", "FS", "DB"}
FORA = {"Out", "Doubtful"}   # contam como desfalque
TITULAR_QB = 50.0            # % de snaps a partir da qual o QB é considerado titular
JANELA = 6                   # nº de jogos usados para medir a importância do jogador


def _importancia(anos) -> pd.DataFrame:
    """Média dos últimos snaps de cada jogador, indexada por (jogador, semana)."""
    s = nfl.load_snap_counts(list(anos)).to_pandas()
    s = s[s["pfr_player_id"].notna()].copy()  # temporada regular e playoffs
    s["pct"] = s[["offense_pct", "defense_pct"]].max(axis=1) * 100
    s["t"] = (s["season"] * 100 + s["week"]).astype("int64")
    s = s.sort_values(["pfr_player_id", "t"])
    s["media"] = s.groupby("pfr_player_id")["pct"].transform(lambda x: x.rolling(JANELA, min_periods=1).mean())
    return s[["pfr_player_id", "t", "media"]].sort_values("t")


def boletim(anos) -> pd.DataFrame:
    """Boletim de lesões da temporada regular, com a importância (média de snaps) de cada jogador."""
    inj = nfl.load_injuries(list(anos)).to_pandas()
    inj = inj.copy()  # temporada regular e playoffs

    ids = nfl.load_players().to_pandas()[["gsis_id", "pfr_id"]].dropna().drop_duplicates("gsis_id")
    inj = inj.merge(ids, on="gsis_id", how="left")
    inj["t"] = (inj["season"] * 100 + inj["week"]).astype("int64")

    # Para cada lesionado, pega a média de snaps do último jogo ANTES da semana do boletim.
    anos_snap = sorted(set(list(anos)) | {min(anos) - 1})
    imp = _importancia(anos_snap)
    com_id = inj[inj["pfr_id"].notna()].sort_values("t")
    com_id = pd.merge_asof(
        com_id, imp.rename(columns={"pfr_player_id": "pfr_id"}),
        on="t", by="pfr_id", allow_exact_matches=False, direction="backward",
    ).rename(columns={"media": "importancia"})
    sem_id = inj[inj["pfr_id"].isna()].assign(importancia=float("nan"))
    out = pd.concat([com_id, sem_id], ignore_index=True)
    out["importancia"] = out["importancia"].fillna(0.0)
    return out


def features_de_boletim(b: pd.DataFrame) -> pd.DataFrame:
    """Uma linha por (temporada, semana, time): QB titular fora e desfalques de ataque e defesa."""
    b = b[b["report_status"].isin(FORA)]

    qb = b[(b["position"] == "QB") & (b["importancia"] >= TITULAR_QB)]
    qb = qb.groupby(["season", "week", "team"]).size().clip(upper=1).rename("qb_fora")
    atq = b[b["position"].isin(POS_ATAQUE)].groupby(["season", "week", "team"])["importancia"].sum() / 100
    dfs = b[b["position"].isin(POS_DEFESA)].groupby(["season", "week", "team"])["importancia"].sum() / 100

    f = pd.concat([qb, atq.rename("les_ataque"), dfs.rename("les_defesa")], axis=1).fillna(0.0).reset_index()
    return f.rename(columns={"team": "time", "season": "temporada", "week": "semana"})


def features_lesoes(anos) -> pd.DataFrame:
    return features_de_boletim(boletim(anos))


FRACAO_FINAL = 0.3  # nas semanas fechadas cerca de 40% a 55% das linhas têm status de jogo (o resto só tem treino)


def semanas_com_boletim(anos) -> set:
    """Conjunto de (temporada, semana) em que o boletim FINAL já saiu.

    Na quarta-feira o arquivo traz só a participação nos treinos; o status de jogo (Out, Doubtful,
    Questionable) vem na sexta. Por isso só vale a semana em que boa parte das linhas já tem status.
    """
    inj = nfl.load_injuries(list(anos)).to_pandas()
    por_semana = inj.groupby(["season", "week"])["report_status"].apply(lambda x: x.notna().mean())
    return {(int(a), int(w)) for (a, w), frac in por_semana.items() if frac >= FRACAO_FINAL}


def detalhes(b: pd.DataFrame, temporada: int, semana: int, time: str, top: int = 6, treino: bool = False) -> list:
    """Jogadores relevantes no boletim de um time (para mostrar na tela). `b` vem de boletim().

    Com treino=True (boletim final ainda não saiu) mostra também quem não treinou. Quem já tem
    status de jogo (Fora, Provável desfalque, Dúvida) entra na previsão; quem só não treinou é informação.
    """
    b = b[(b["season"] == temporada) & (b["week"] == semana) & (b["team"] == time)]
    tem_status = b["report_status"].notna()
    if treino:
        nao_treinou = b["practice_status"].fillna("").str.startswith("Did Not")
        b = b[tem_status | nao_treinou]
    else:
        b = b[tem_status]
    b = b[(b["importancia"] >= 30) | (b["position"] == "QB")]
    b = b.sort_values("importancia", ascending=False).head(top)
    return [
        {"nome": r.full_name, "posicao": r.position,
         "status": r.report_status if pd.notna(r.report_status) else "Não treinou",
         "lesao": None if pd.isna(r.report_primary_injury) else r.report_primary_injury,
         "importancia": int(round(float(r.importancia)))}
        for r in b.itertuples()
    ]
