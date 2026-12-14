"""Modelo do Fator Casa (projeto Previsor_esportivo) dentro do Film Room.

Regressão logística sobre cinco números por jogo:
  linha de aposta (spread), diferença de Elo, de pontos feitos e sofridos nos últimos 5 jogos e de descanso.
Sem a linha de aposta, usa a versão com os outros quatro. Cada número só usa jogos anteriores.
"""
import numpy as np
import pandas as pd
import nflreadpy as nfl
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ELO_K = 20
ELO_CASA = 48
ELO_MEDIA = 1500
ELO_REGRESSAO = 0.33
JANELA_FORMA = 5
MIN_JOGOS_FORMA = 3
PRIMEIRA_TEMP = 2006
PRIMEIRA_TEMP_TESTE = 2012

FEATS_FULL = ["spread_line", "dif_elo", "dif_pf", "dif_pa", "dif_rest"]  # com linha de aposta
FEATS_BASE = ["dif_elo", "dif_pf", "dif_pa", "dif_rest"]                 # sem linha de aposta
FRANQUIAS = {"OAK": "LV", "SD": "LAC", "STL": "LA"}


def _modelo():
    return make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))


def carregar_jogos(ano_final: int) -> pd.DataFrame:
    """Calendário, placares, descanso e linha de aposta de 2006 até `ano_final` (nflverse)."""
    j = nfl.load_schedules(list(range(PRIMEIRA_TEMP, ano_final + 1))).to_pandas()
    j["gameday"] = pd.to_datetime(j["gameday"])
    for c in ("home_team", "away_team"):
        j[c] = j[c].replace(FRANQUIAS)
    return j.sort_values(["gameday", "game_id"]).reset_index(drop=True)


def calcular_elo(jg: pd.DataFrame, k: float = None, vantagem_casa: float = None, regressao: float = None):
    """Elo ANTES de cada jogo (sem vazamento), mais o Elo atual de cada time.

    k, vantagem_casa e regressao usam os valores do projeto quando não são informados; ajustar_elo()
    os recebe para testar combinações.
    """
    k = ELO_K if k is None else k
    vantagem_casa = ELO_CASA if vantagem_casa is None else vantagem_casa
    regressao = ELO_REGRESSAO if regressao is None else regressao
    elo, h_elo, a_elo, ultima = {}, [], [], None
    for r in jg.itertuples():
        if ultima is not None and r.season != ultima:  # volta parte do caminho à média a cada temporada
            for t in elo:
                elo[t] = (1 - regressao) * elo[t] + regressao * ELO_MEDIA
        ultima = r.season
        eh, ea = elo.get(r.home_team, ELO_MEDIA), elo.get(r.away_team, ELO_MEDIA)
        h_elo.append(eh)
        a_elo.append(ea)
        esperado = 1 / (1 + 10 ** (-((eh + vantagem_casa) - ea) / 400))
        margem = r.home_score - r.away_score
        resultado = 1.0 if margem > 0 else 0.0
        ajuste = k * np.log(abs(margem) + 1) * (resultado - esperado)
        elo[r.home_team] = eh + ajuste
        elo[r.away_team] = ea - ajuste
    return np.array(h_elo), np.array(a_elo), elo


def ajustar_elo(jogos: pd.DataFrame, ate: int = 2015, desde: int = 2010,
                ks=(10, 15, 20, 25, 30), casas=(30, 48, 65), regressoes=(0.2, 0.33, 0.5)) -> pd.DataFrame:
    """Testa combinações de parâmetros do Elo usando SÓ jogos até `ate` (nunca o período de teste).

    A nota de cada combinação é o log-loss da chance de vitória que o próprio Elo dá, nos jogos de
    `desde` a `ate` (os anos antes de `desde` servem só para o Elo "esquentar"). Menor é melhor.
    """
    jg = jogos[jogos["season"] <= ate].dropna(subset=["home_score", "away_score"])
    jg = jg[jg["home_score"] != jg["away_score"]].sort_values(["gameday", "game_id"]).reset_index(drop=True)
    y = (jg["home_score"] > jg["away_score"]).astype(int).values
    avaliar = (jg["season"] >= desde).values
    linhas = []
    for k in ks:
        for casa in casas:
            for reg in regressoes:
                h, a, _ = calcular_elo(jg, k=k, vantagem_casa=casa, regressao=reg)
                p = np.clip(1 / (1 + 10 ** (-((h + casa) - a) / 400)), 1e-6, 1 - 1e-6)
                ll = -np.mean(y[avaliar] * np.log(p[avaliar]) + (1 - y[avaliar]) * np.log(1 - p[avaliar]))
                linhas.append({"k": k, "vantagem_casa": casa, "regressao": reg, "logloss": float(ll)})
    return pd.DataFrame(linhas).sort_values("logloss").reset_index(drop=True)


def medias_moveis(jogados: pd.DataFrame) -> pd.DataFrame:
    """Pontos feitos (pf) e sofridos (pa) dos últimos 5 jogos de cada time, sem o jogo atual (shift)."""
    casa = jogados[["game_id", "gameday", "home_team", "home_score", "away_score"]].rename(
        columns={"home_team": "team", "home_score": "pf", "away_score": "pa"})
    fora = jogados[["game_id", "gameday", "away_team", "away_score", "home_score"]].rename(
        columns={"away_team": "team", "away_score": "pf", "home_score": "pa"})
    longo = pd.concat([casa, fora]).sort_values(["team", "gameday", "game_id"])
    for c in ("pf", "pa"):
        longo[c + "_med5"] = longo.groupby("team")[c].transform(
            lambda s: s.shift(1).rolling(JANELA_FORMA, min_periods=MIN_JOGOS_FORMA).mean())
    return longo


def construir(jogos: pd.DataFrame) -> dict:
    """Calcula as cinco features de todos os jogos já disputados e o estado atual dos times."""
    jogados = (jogos.dropna(subset=["home_score", "away_score"]).sort_values(["gameday", "game_id"]).reset_index(drop=True))
    jogados = jogados[jogados["home_score"] != jogados["away_score"]].reset_index(drop=True)
    jogados["home_win"] = (jogados["home_score"] > jogados["away_score"]).astype(int)

    h_elo, a_elo, elo_atual = calcular_elo(jogados)
    jogados["elo_casa"], jogados["elo_fora"] = h_elo, a_elo
    jogados["dif_elo"] = h_elo - a_elo

    longo = medias_moveis(jogados)
    feat = longo[["game_id", "team", "pf_med5", "pa_med5"]]
    h = feat.rename(columns={"team": "home_team", "pf_med5": "h_pf", "pa_med5": "h_pa"})
    a = feat.rename(columns={"team": "away_team", "pf_med5": "a_pf", "pa_med5": "a_pa"})
    t = jogados.merge(h, on=["game_id", "home_team"]).merge(a, on=["game_id", "away_team"])
    t["dif_pf"] = t["h_pf"] - t["a_pf"]
    t["dif_pa"] = t["h_pa"] - t["a_pa"]
    t["dif_rest"] = t["home_rest"] - t["away_rest"]
    ultimos = longo.groupby("team").tail(JANELA_FORMA).groupby("team")[["pf", "pa"]].mean()
    return {"tabela": t, "elo": elo_atual, "ultimos": ultimos}


def backtest(tabela: pd.DataFrame) -> pd.DataFrame:
    """Cada temporada prevista com o modelo treinado só nas anteriores."""
    t = tabela.dropna(subset=FEATS_FULL)
    partes = []
    for ano in range(PRIMEIRA_TEMP_TESTE, int(t["season"].max()) + 1):
        tr, te = t[t["season"] < ano], t[t["season"] == ano]
        if te.empty:
            continue
        p_full = _modelo().fit(tr[FEATS_FULL], tr["home_win"]).predict_proba(te[FEATS_FULL])[:, 1]
        p_base = _modelo().fit(tr[FEATS_BASE], tr["home_win"]).predict_proba(te[FEATS_BASE])[:, 1]
        partes.append(te[["game_id", "season", "game_type", "home_win"]].assign(p_full=p_full, p_base=p_base))
    return pd.concat(partes, ignore_index=True)


# ----------------------------------------------------------------------------
# Previsão de uma temporada, com a explicação em pontos percentuais
# ----------------------------------------------------------------------------
from statistics import NormalDist

_inv = NormalDist().inv_cdf


def _z(p):
    return _inv(min(max(float(p), 0.02), 0.98))


def inclinacao(ps, margens, padrao=12.0):
    """k que melhor liga z(p) à margem real do mandante (mínimos quadrados sem intercepto)."""
    zs = np.array([_z(p) for p in ps])
    m = np.array(margens, dtype=float)
    ok = np.isfinite(zs) & np.isfinite(m)
    return float((zs[ok] * m[ok]).sum() / (zs[ok] ** 2).sum()) if ok.sum() >= 50 else padrao


def pontos_percentuais(modelo, X: pd.DataFrame, feats: list, neutro: bool = False):
    """Quanto cada número move a chance da casa, em pontos percentuais.

    As features são padronizadas, então com um jogo médio a chance é a do ponto de partida (efeito
    de jogar em casa). Devolve (p_base, p_final, pontos); a soma dos pontos é p_final - p_base.
    """
    sc = modelo.named_steps["standardscaler"]
    lg = modelo.named_steps["logisticregression"]
    if neutro:
        # Campo neutro: sem vantagem de jogar em casa. Trocar os times inverte o sinal de todos os
        # números, então a chance é simétrica: ponto de partida de 50% e peso = coeficiente x valor.
        c = X[feats].values / sc.scale_ * lg.coef_[0]
        base = 0.0
    else:
        c = sc.transform(X[feats]) * lg.coef_[0]
        base = float(lg.intercept_[0])
    sig = lambda x: 1.0 / (1.0 + np.exp(-x))
    l_final = base + c.sum(axis=1)
    p0, pf = sig(base), sig(l_final)
    dif = l_final - base
    grande = np.abs(dif) > 1e-6
    incl = np.where(grande, (pf - p0) / np.where(grande, dif, 1.0), p0 * (1 - p0))
    return float(p0), pf, c * incl[:, None] * 100


def prob_do_mercado(ml_casa, ml_fora):
    """Chance de a casa vencer implícita nas odds (moneyline), sem a margem da casa de apostas."""
    def p(ml):
        return -ml / (-ml + 100) if ml < 0 else 100 / (ml + 100)
    if pd.isna(ml_casa) or pd.isna(ml_fora):
        return None
    a, b = p(ml_casa), p(ml_fora)
    return round(a / (a + b), 3)


def _num(v, nd=1):
    return None if pd.isna(v) else round(float(v), nd)


def calibrar_k(S: dict) -> float:
    """k que converte a chance de vitória em margem esperada (ajustado no histórico de 2016 em diante)."""
    bt = backtest(S["tabela"])
    bt = bt[bt["season"] >= 2016]
    marg = S["tabela"].set_index("game_id").loc[bt["game_id"]]
    return inclinacao(bt["p_full"], (marg["home_score"] - marg["away_score"]).values)


def previsoes_temporada(jogos: pd.DataFrame, S: dict, ano: int, k: float = None) -> dict:
    """Previsão do Fator Casa para todos os jogos da temporada regular `ano` (jogados ou não).

    Jogo já disputado: usa só o que existia antes dele (modelo treinado nas temporadas anteriores).
    Jogo futuro: usa o estado atual dos times (Elo, últimos 5 jogos) e o modelo treinado até hoje.
    """
    t = S["tabela"].dropna(subset=FEATS_BASE).copy()
    k = calibrar_k(S) if k is None else k

    treino_passado = t[t["season"] < ano]
    com_linha = treino_passado.dropna(subset=FEATS_FULL)
    m_full_p = _modelo().fit(com_linha[FEATS_FULL], com_linha["home_win"])
    m_base_p = _modelo().fit(treino_passado[FEATS_BASE], treino_passado["home_win"])
    todo = t.dropna(subset=FEATS_FULL)
    m_full_f = _modelo().fit(todo[FEATS_FULL], todo["home_win"])
    m_base_f = _modelo().fit(t[FEATS_BASE], t["home_win"])

    cal = jogos[jogos["season"] == ano]  # temporada regular e playoffs
    ja = t.set_index("game_id")
    saida = {}
    for r in cal.itertuples():
        if r.game_id in ja.index:  # já disputado (e com dados)
            x = ja.loc[[r.game_id]]
            entradas = {
                "elo_casa": _num(x["elo_casa"].iloc[0], 0), "elo_fora": _num(x["elo_fora"].iloc[0], 0),
                "pf_casa": _num(x["h_pf"].iloc[0]), "pf_fora": _num(x["a_pf"].iloc[0]),
                "pa_casa": _num(x["h_pa"].iloc[0]), "pa_fora": _num(x["a_pa"].iloc[0]),
            }
            full, base = m_full_p, m_base_p
        else:
            if not pd.isna(r.home_score) or r.home_team not in S["elo"] or r.away_team not in S["elo"]:
                continue
            u = S["ultimos"]
            x = pd.DataFrame([{
                "dif_elo": S["elo"][r.home_team] - S["elo"][r.away_team],
                "dif_pf": u.loc[r.home_team, "pf"] - u.loc[r.away_team, "pf"],
                "dif_pa": u.loc[r.home_team, "pa"] - u.loc[r.away_team, "pa"],
                "dif_rest": (r.home_rest - r.away_rest) if not pd.isna(r.home_rest) and not pd.isna(r.away_rest) else 0.0,
                "spread_line": r.spread_line,
            }])
            entradas = {
                "elo_casa": _num(S["elo"][r.home_team], 0), "elo_fora": _num(S["elo"][r.away_team], 0),
                "pf_casa": _num(u.loc[r.home_team, "pf"]), "pf_fora": _num(u.loc[r.away_team, "pf"]),
                "pa_casa": _num(u.loc[r.home_team, "pa"]), "pa_fora": _num(u.loc[r.away_team, "pa"]),
            }
            full, base = m_full_f, m_base_f
        tem_linha = bool(pd.notna(x["spread_line"].iloc[0])) if "spread_line" in x else False
        feats, modelo = (FEATS_FULL, full) if tem_linha else (FEATS_BASE, base)
        neutro = getattr(r, "location", "Home") == "Neutral"
        p0, pf, pp = pontos_percentuais(modelo, x, feats, neutro=neutro)
        entradas.update({"linha": _num(x["spread_line"].iloc[0]) if tem_linha else None,
                         "descanso_casa": _num(r.home_rest, 0), "descanso_fora": _num(r.away_rest, 0)})
        saida[r.game_id] = {
            "modelo": "fatorcasa",
            "com_linha": tem_linha,
            "neutro": bool(neutro),
            "prob_casa": round(float(pf[0]), 3),
            "base": round(p0, 3),
            "margem": round(float(k * _z(pf[0])), 1),
            "pontos": {f: round(float(pp[0, i]), 1) for i, f in enumerate(feats)},
            "entradas": entradas,
            "mercado": prob_do_mercado(r.home_moneyline, r.away_moneyline),
        }
    return saida
