"""Testes do modelo principal (Fator Casa): Elo, médias móveis, features e explicação em pontos percentuais.

Usam jogos inventados (sem rede). Os testes de "sem vazamento" mudam o resultado de um jogo e conferem que
nada que veio antes dele se alterou: é o erro mais caro num modelo de previsão.
"""
import numpy as np
import pandas as pd
import pytest

from film_room import fatorcasa as fc

TIMES = ["AAA", "BBB", "CCC", "DDD"]


def jogos_falsos(temporadas=2, rodadas=6, seed=1):
    """Calendário de 4 times em que todos jogam toda rodada, sem empates, com datas crescentes."""
    rng = np.random.default_rng(seed)
    linhas = []
    for s in range(2020, 2020 + temporadas):
        dia = pd.Timestamp(f"{s}-09-10")
        for r in range(rodadas):
            pares = [(0, 1), (2, 3)] if r % 2 == 0 else [(1, 2), (3, 0)]
            for h, a in pares:
                if (r + h) % 3 == 0:  # alterna quem joga em casa
                    h, a = a, h
                pf, pa = int(rng.integers(10, 40)), int(rng.integers(10, 40))
                if pf == pa:
                    pf += 3
                linhas.append({
                    "game_id": f"{s}_{r:02d}_{TIMES[h]}_{TIMES[a]}", "season": s,
                    "gameday": dia + pd.Timedelta(days=7 * r),
                    "home_team": TIMES[h], "away_team": TIMES[a], "home_score": pf, "away_score": pa,
                    "home_rest": 7, "away_rest": int(rng.choice([6, 7, 10])), "spread_line": float(rng.normal(0, 4)),
                })
    return pd.DataFrame(linhas)


# ---------------------------------------------------------------- Elo

def test_elo_comeca_na_media_e_vencedor_sobe():
    um = pd.DataFrame([{"season": 2020, "home_team": "AAA", "away_team": "BBB", "home_score": 30, "away_score": 10}])
    h, a, elo = fc.calcular_elo(um)
    assert h[0] == a[0] == fc.ELO_MEDIA
    assert elo["AAA"] > fc.ELO_MEDIA > elo["BBB"]


def test_elo_e_soma_zero():
    _, _, elo = fc.calcular_elo(jogos_falsos())
    assert sum(elo.values()) == pytest.approx(len(TIMES) * fc.ELO_MEDIA)


def test_elo_antes_do_jogo_nao_depende_do_resultado_dele():
    jg = jogos_falsos()
    h1, a1, elo1 = fc.calcular_elo(jg)
    alterado = jg.copy()
    alterado.loc[alterado.index[-1], ["home_score", "away_score"]] = [0, 50]
    h2, a2, elo2 = fc.calcular_elo(alterado)
    assert np.array_equal(h1, h2) and np.array_equal(a1, a2)  # o Elo "antes" é idêntico
    assert elo1 != elo2  # só o Elo "depois" muda


def test_elo_volta_parte_do_caminho_para_a_media_na_nova_temporada():
    jg = pd.DataFrame([
        {"season": 2020, "home_team": "AAA", "away_team": "BBB", "home_score": 40, "away_score": 3},
        {"season": 2021, "home_team": "AAA", "away_team": "BBB", "home_score": 20, "away_score": 17},
    ])
    elo_fim_2020 = fc.calcular_elo(jg.iloc[:1])[2]["AAA"]
    h, _, _ = fc.calcular_elo(jg)
    esperado = (1 - fc.ELO_REGRESSAO) * elo_fim_2020 + fc.ELO_REGRESSAO * fc.ELO_MEDIA
    assert h[1] == pytest.approx(esperado)


# ------------------------------------------------------ médias móveis e features

def test_medias_moveis_nao_usam_o_jogo_atual():
    longo = fc.medias_moveis(jogos_falsos(temporadas=1))
    aaa = longo[longo["team"] == "AAA"].reset_index(drop=True)
    assert aaa["pf_med5"].iloc[:fc.MIN_JOGOS_FORMA].isna().all()  # poucos jogos antes: sem média
    assert aaa["pf_med5"].iloc[fc.MIN_JOGOS_FORMA] == pytest.approx(aaa["pf"].iloc[:fc.MIN_JOGOS_FORMA].mean())


def test_construir_ignora_empates_e_calcula_as_diferencas():
    jg = jogos_falsos(temporadas=1)
    jg.loc[0, ["home_score", "away_score"]] = [20, 20]
    S = fc.construir(jg)
    t = S["tabela"]
    assert jg.loc[0, "game_id"] not in set(t["game_id"])
    assert len(t) == len(jg) - 1
    assert (t["dif_elo"] == t["elo_casa"] - t["elo_fora"]).all()
    assert (t["dif_rest"] == t["home_rest"] - t["away_rest"]).all()
    assert (t["home_win"] == (t["home_score"] > t["away_score"]).astype(int)).all()


def test_construir_sem_vazamento_nas_features():
    jg = jogos_falsos()
    cols = ["dif_elo", "dif_pf", "dif_pa"]
    antes = fc.construir(jg)["tabela"].set_index("game_id")[cols]
    alterado = jg.copy()
    alterado.loc[alterado.index[-1], ["home_score", "away_score"]] = [0, 60]
    depois = fc.construir(alterado)["tabela"].set_index("game_id")[cols]
    pd.testing.assert_frame_equal(antes, depois)  # o último jogo não entra nas próprias features


def test_ajustar_elo_ordena_e_nao_olha_alem_do_ano_limite():
    jg = jogos_falsos(temporadas=3)
    grade = dict(ate=2021, desde=2021, ks=(10, 20), casas=(30, 48), regressoes=(0.33,))
    r1 = fc.ajustar_elo(jg, **grade)
    assert len(r1) == 4
    assert r1["logloss"].is_monotonic_increasing
    futuro = jg.copy()
    futuro.loc[futuro["season"] == 2022, ["home_score", "away_score"]] = [0, 99]
    pd.testing.assert_frame_equal(r1, fc.ajustar_elo(futuro, **grade))


# ------------------------------------------------------------ backtest

def tabela_para_backtest(seed=3):
    rng = np.random.default_rng(seed)
    anos = list(range(2010, 2015))
    t = pd.DataFrame({"season": np.repeat(anos, 80)})
    n = len(t)
    t["game_id"] = [f"g{i}" for i in range(n)]
    t["game_type"] = "REG"
    for c in fc.FEATS_FULL:
        t[c] = rng.normal(0, 1, n)
    t["home_win"] = (t["dif_elo"] + rng.normal(0, 1, n) > 0).astype(int)
    return t


def test_backtest_so_preve_temporadas_depois_do_treino():
    bt = fc.backtest(tabela_para_backtest())
    assert set(bt["season"]) == {2012, 2013, 2014}
    assert len(bt) == 3 * 80
    assert bt[["p_full", "p_base"]].gt(0).all().all() and bt[["p_full", "p_base"]].lt(1).all().all()


def test_backtest_nao_usa_o_futuro_nem_a_propria_temporada():
    t = tabela_para_backtest()
    antes = fc.backtest(t)
    for ano_alterado in (2013, 2014):
        alterado = t.copy()
        alterado.loc[alterado["season"] == ano_alterado, "home_win"] = 1 - alterado["home_win"]
        depois = fc.backtest(alterado)
        for ano in (2012, 2013, 2014):
            if ano > ano_alterado:
                continue  # temporadas depois da alterada podem mudar: treinaram com ela, e isso é permitido
            a, d = antes[antes["season"] == ano], depois[depois["season"] == ano]
            # as previsões de uma temporada não podem depender dos resultados dela mesma nem dos posteriores
            assert np.allclose(a["p_full"].values, d["p_full"].values), (ano, ano_alterado)


# ------------------------------------------------ explicação e mercado

def modelo_treinado(seed=5):
    rng = np.random.default_rng(seed)
    X = pd.DataFrame(rng.normal(0, 1, (300, len(fc.FEATS_BASE))), columns=fc.FEATS_BASE)
    y = (X["dif_elo"] + rng.normal(0, 1, 300) > 0).astype(int)
    return fc._modelo().fit(X, y), X


def test_pontos_percentuais_somam_a_diferenca_e_batem_com_o_modelo():
    m, X = modelo_treinado()
    p0, pf, pontos = fc.pontos_percentuais(m, X.iloc[:25], fc.FEATS_BASE)
    assert np.allclose(pontos.sum(axis=1) / 100, pf - p0)
    assert np.allclose(pf, m.predict_proba(X.iloc[:25][fc.FEATS_BASE])[:, 1])


def test_campo_neutro_parte_de_50_e_e_simetrico():
    m, X = modelo_treinado()
    linha = X.iloc[:10]
    p0, pf, _ = fc.pontos_percentuais(m, linha, fc.FEATS_BASE, neutro=True)
    _, pf_troca, _ = fc.pontos_percentuais(m, -linha, fc.FEATS_BASE, neutro=True)
    assert p0 == pytest.approx(0.5)
    assert np.allclose(pf + pf_troca, 1.0)  # trocar mandante e visitante inverte a chance


def test_prob_do_mercado_remove_a_margem_da_casa():
    assert fc.prob_do_mercado(-150, 130) == pytest.approx(0.58, abs=0.001)
    assert fc.prob_do_mercado(-110, -110) == pytest.approx(0.5)
    assert fc.prob_do_mercado(float("nan"), 130) is None


def test_inclinacao_recupera_o_k_verdadeiro_e_usa_padrao_com_pouca_amostra():
    rng = np.random.default_rng(7)
    ps = rng.uniform(0.1, 0.9, 400)
    margens = 14.0 * np.array([fc._z(p) for p in ps]) + rng.normal(0, 1, 400)
    assert fc.inclinacao(ps, margens) == pytest.approx(14.0, rel=0.05)
    assert fc.inclinacao(ps[:10], margens[:10]) == 12.0
