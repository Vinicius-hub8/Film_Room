"""Perfil automático de forças e fraquezas de um time (ataque e defesa)."""
import pandas as pd

MIN_JOGADAS = 40      # amostra mínima por métrica para entrar no ranking
TOP = 8               # ranks 1..TOP = força
BASE = 25             # ranks BASE..32 = fraqueza


def _bool(s: pd.Series) -> pd.Series:
    return s.fillna(False).astype(bool)


def preparar(df: pd.DataFrame) -> pd.DataFrame:
    """Cria colunas auxiliares, incluindo 'a corrida está funcionando no jogo?'.

    Usa só rushes ANTES da jogada atual (sem vazamento): média de EPA das
    corridas anteriores do time naquele jogo, com pelo menos 4 corridas.
    """
    df = df.sort_values(["game_id", "play_id"]).copy()
    for col in ["is_play_action", "is_motion"]:
        df[col] = _bool(df[col]) if col in df else False
    df["n_blitzers"] = df["n_blitzers"] if "n_blitzers" in df else float("nan")

    chaves = [df["game_id"], df["posteam"]]
    eh_corrida = df["rush"] == 1
    soma = df["epa"].where(eh_corrida, 0).groupby(chaves).cumsum()
    n = eh_corrida.groupby(chaves).cumsum()
    media = (soma / n).where(n >= 4)
    df["corrida_boa"] = media > 0
    df["corrida_ruim"] = media <= 0   # NaN (poucas corridas) fica False nos dois
    return df


def _metricas_ataque(df):
    p = df["pass"] == 1
    return {
        "Passe (geral)": p,
        "Corrida (geral)": df["rush"] == 1,
        "Passe com play action": p & df["is_play_action"],
        "Passe sem play action": p & ~df["is_play_action"],
        "Passe com motion": p & df["is_motion"],
        "Passe sem motion": p & ~df["is_motion"],
        "Passe no 3º down": p & (df["down"] == 3),
        "Passe contra blitz (3+)": p & (df["n_blitzers"] >= 3),
        "Passe com a corrida funcionando": p & df["corrida_boa"],
        "Passe com a corrida NÃO funcionando": p & df["corrida_ruim"],
    }


def _metricas_defesa(df):
    p = df["pass"] == 1
    return {
        "Passe permitido": p,
        "Corrida permitida": df["rush"] == 1,
        "Contra play action": p & df["is_play_action"],
        "Contra motion": p & df["is_motion"],
        "Passe permitido no 3º down": p & (df["down"] == 3),
    }


def _ranking(df, coluna_time, metricas, melhor_alto):
    linhas = []
    for nome, mask in metricas.items():
        sub = df[mask]
        g = sub.groupby(coluna_time)["epa"].agg(["mean", "count"])
        g = g[g["count"] >= MIN_JOGADAS]
        g["rank"] = g["mean"].rank(ascending=not melhor_alto, method="min").astype(int)
        g["metrica"] = nome
        g["liga"] = sub["epa"].mean()
        g["n_times"] = len(g)
        linhas.append(g.reset_index().rename(columns={coluna_time: "time"}))
    out = pd.concat(linhas, ignore_index=True)
    return out.rename(columns={"mean": "epa", "count": "jogadas"})


def perfil(df: pd.DataFrame, time: str) -> pd.DataFrame:
    """Tabela com EPA/jogada do time em cada métrica, média da liga e rank (1 = melhor)."""
    df = preparar(df)
    atq = _ranking(df, "posteam", _metricas_ataque(df), melhor_alto=True)
    dfs = _ranking(df, "defteam", _metricas_defesa(df), melhor_alto=False)
    atq["lado"], dfs["lado"] = "Ataque", "Defesa"
    t = pd.concat([atq, dfs], ignore_index=True)
    t = t[t["time"] == time].copy()
    t["classe"] = "neutro"
    t.loc[t["rank"] <= TOP, "classe"] = "FORÇA"
    t.loc[t["rank"] >= BASE, "classe"] = "FRAQUEZA"
    return t[["lado", "metrica", "epa", "liga", "rank", "n_times", "jogadas", "classe"]]\
        .sort_values(["lado", "rank"]).reset_index(drop=True)


def resumo_texto(t: pd.DataFrame, time: str) -> str:
    """Texto curto com forças e fraquezas."""
    def linha(r):
        return (f"- {r.lado}: {r.metrica} (EPA {r.epa:+.2f} vs liga {r.liga:+.2f}, "
                f"{r['rank']}º de {r.n_times}, {r.jogadas} jogadas)")
    fortes = [linha(r) for _, r in t[t["classe"] == "FORÇA"].iterrows()]
    fracos = [linha(r) for _, r in t[t["classe"] == "FRAQUEZA"].iterrows()]
    return (f"{time} - PONTOS FORTES\n" + ("\n".join(fortes) or "- nenhum destaque") +
            f"\n\n{time} - PONTOS FRACOS\n" + ("\n".join(fracos) or "- nenhum destaque"))
