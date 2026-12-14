"""Perfil automático de forças e fraquezas de um time (ataque e defesa)."""
import numpy as np
import pandas as pd
from scipy.special import ndtr
from sklearn.linear_model import RidgeCV
from sklearn.model_selection import GroupKFold

from film_room.filtros import sem_garbage_time

MIN_JOGADAS = 40      # amostra mínima por métrica para entrar no ranking
TOP = 8               # ranks 1..TOP = candidato a força
BASE = 25             # ranks BASE..32 = candidato a fraqueza
CONFIANCA_MINIMA = 0.75  # chance mínima de a diferença para a média da liga ser real (não sorte da amostra)
ALFAS = (10, 30, 100, 300, 1000, 3000, 10000)  # força do encolhimento testada na validação cruzada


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


def _efeitos(sub: pd.DataFrame) -> pd.DataFrame:
    """Efeito de cada time no EPA, já descontando o adversário e com encolhimento (regressão ridge).

    Modelo: EPA da jogada = média da liga + efeito do time com a bola + efeito do time que defende.
    Assim, um ataque que enfrentou defesas ruins não ganha crédito por isso. O ridge puxa para zero os
    times com poucas jogadas, em que o EPA bruto é quase só ruído, e a força do encolhimento (alfa) é
    escolhida por validação cruzada em blocos de jogos inteiros. A incerteza de cada efeito vem da
    leitura bayesiana do ridge: variância = sigma2 * inversa(X'X + alfa*I).
    """
    times = sorted(set(sub["posteam"]) | set(sub["defteam"]))
    pos = {t: i for i, t in enumerate(times)}
    n = len(times)
    linhas = np.arange(len(sub))
    X = np.zeros((len(sub), 2 * n))
    X[linhas, sub["posteam"].map(pos).values] = 1.0
    X[linhas, n + sub["defteam"].map(pos).values] = 1.0
    y = sub["epa"].values.astype(float)

    jogos = sub["game_id"].values
    folhas = min(5, len(np.unique(jogos)))
    cv = list(GroupKFold(n_splits=max(folhas, 2)).split(X, y, jogos))
    modelo = RidgeCV(alphas=ALFAS, cv=cv).fit(X, y)

    centrado = X - X.mean(axis=0)
    residuo = y - modelo.predict(X)
    sigma2 = float((residuo ** 2).sum() / max(len(y) - 2, 1))
    cov = sigma2 * np.linalg.inv(centrado.T @ centrado + modelo.alpha_ * np.eye(2 * n))
    dp = np.sqrt(np.diag(cov))
    return pd.DataFrame({
        "time": times,
        "ataque": modelo.coef_[:n], "defesa": modelo.coef_[n:],
        "dp_ataque": dp[:n], "dp_defesa": dp[n:],
    }).set_index("time")


def _ranking(df, coluna_time, metricas, melhor_alto):
    linhas = []
    for nome, mask in metricas.items():
        sub = df[mask]
        if sub.empty:
            continue
        g = sub.groupby(coluna_time)["epa"].agg(["mean", "count"])
        g = g[g["count"] >= MIN_JOGADAS]
        if g.empty:
            continue
        ef = _efeitos(sub)
        lado = "ataque" if coluna_time == "posteam" else "defesa"
        liga = sub["epa"].mean()
        g["epa"] = liga + ef.loc[g.index, lado]      # EPA ajustado pelo adversário e encolhido
        z = ef.loc[g.index, lado] / ef.loc[g.index, "dp_" + lado]
        # chance de o time estar de fato do lado bom da média da liga (ataque: acima; defesa: abaixo)
        g["confianca"] = ndtr(z if melhor_alto else -z)
        g["rank"] = g["epa"].rank(ascending=not melhor_alto, method="min").astype(int)
        g["metrica"] = nome
        g["liga"] = liga
        g["n_times"] = len(g)
        linhas.append(g.reset_index().rename(columns={coluna_time: "time", "mean": "epa_bruto", "count": "jogadas"}))
    return pd.concat(linhas, ignore_index=True)


def ranking_da_liga(df: pd.DataFrame, limpar: bool = False) -> pd.DataFrame:
    """Ranking dos 32 times em todas as métricas de ataque e de defesa (calcule uma vez e reuse).

    limpar=True tira o garbage time e as jogadas de ajoelhada e spike antes de medir o EPA. Fica desligado
    por padrão porque, no teste meia-a-meia (avaliacao.py), o filtro deixou o ranking MENOS estável: ele
    joga fora jogadas e a amostra de cada time já é pequena.
    """
    df = preparar(df)  # a média de corridas anteriores usa todas as jogadas; o filtro vem depois
    if limpar:
        df = sem_garbage_time(df)
    atq = _ranking(df, "posteam", _metricas_ataque(df), melhor_alto=True)
    dfs = _ranking(df, "defteam", _metricas_defesa(df), melhor_alto=False)
    atq["lado"], dfs["lado"] = "Ataque", "Defesa"
    return pd.concat([atq, dfs], ignore_index=True)


def perfil(df: pd.DataFrame, time: str, ranking: pd.DataFrame = None, limpar: bool = False) -> pd.DataFrame:
    """Tabela com o EPA/jogada do time em cada métrica, média da liga, rank (1 = melhor) e confiança.

    Passe `ranking` (de ranking_da_liga) para não recalcular a liga inteira a cada time.
    Só vira FORÇA ou FRAQUEZA quem está no topo ou no fim do ranking E tem confiança suficiente de que
    a diferença para a média da liga não é só sorte da amostra.
    """
    if ranking is None:
        ranking = ranking_da_liga(df, limpar=limpar)
    t = ranking[ranking["time"] == time].copy()
    t["classe"] = "neutro"
    t.loc[(t["rank"] <= TOP) & (t["confianca"] >= CONFIANCA_MINIMA), "classe"] = "FORÇA"
    t.loc[(t["rank"] >= BASE) & (t["confianca"] <= 1 - CONFIANCA_MINIMA), "classe"] = "FRAQUEZA"
    return t[["lado", "metrica", "epa", "epa_bruto", "liga", "rank", "n_times", "jogadas", "confianca", "classe"]]\
        .sort_values(["lado", "rank"]).reset_index(drop=True)


def resumo_texto(t: pd.DataFrame, time: str) -> str:
    """Texto curto com forças e fraquezas."""
    def linha(r):
        return (f"- {r.lado}: {r.metrica} (EPA {r.epa:+.2f} vs liga {r.liga:+.2f}, "
                f"{r['rank']}º de {r.n_times}, {r.jogadas} jogadas, confiança {r.confianca:.0%})")
    fortes = [linha(r) for _, r in t[t["classe"] == "FORÇA"].iterrows()]
    fracos = [linha(r) for _, r in t[t["classe"] == "FRAQUEZA"].iterrows()]
    return (f"{time} - PONTOS FORTES\n" + ("\n".join(fortes) or "- nenhum destaque") +
            f"\n\n{time} - PONTOS FRACOS\n" + ("\n".join(fracos) or "- nenhum destaque"))
