import numpy as np
import pandas as pd
import pytest

from film_room.avaliacao import (
    comparar,
    diferenca_com_ic,
    diferenca_epa,
    estabilidade,
    metricas,
    persistencia,
    prever_por_temporada,
    veredito,
)


def test_metricas_com_valores_conhecidos():
    m = metricas([1, 0], [0.8, 0.3])
    assert m["acerto"] == 1.0
    assert m["logloss"] == pytest.approx(-(np.log(0.8) + np.log(0.7)) / 2)
    assert m["brier"] == pytest.approx((0.2**2 + 0.3**2) / 2)


def test_dois_modelos_iguais_nao_tem_diferenca():
    a = np.random.default_rng(1).normal(0.6, 0.2, 300)
    d = diferenca_com_ic(a, a)
    assert d["valor"] == 0 and d["baixo"] == 0 and d["alto"] == 0


def test_intervalo_exclui_o_zero_quando_a_diferenca_e_real():
    rng = np.random.default_rng(2)
    b = rng.normal(0.6, 0.2, 500)
    d = diferenca_com_ic(b + 0.1 + rng.normal(0, 0.02, 500), b)
    assert d["baixo"] > 0
    assert veredito(d) == "pior"
    assert veredito({"valor": -0.1, "baixo": -0.2, "alto": -0.05}) == "melhor"
    assert veredito({"valor": 0.0, "baixo": -0.01, "alto": 0.01}) == "igual"


def test_comparar_reconhece_o_modelo_melhor_e_o_empate():
    rng = np.random.default_rng(3)
    p_real = rng.uniform(0.15, 0.85, 3000)
    y = (rng.uniform(size=3000) < p_real).astype(int)
    previsoes = {"ref": np.full(3000, 0.5), "bom": p_real, "copia": np.full(3000, 0.5)}
    nomes = {"ref": "Referência", "bom": "Bom", "copia": "Cópia"}
    linhas = {l["id"]: l for l in comparar(y, previsoes, nomes, referencia="ref")}
    assert linhas["ref"]["referencia"] and linhas["ref"]["dif_logloss"] is None
    assert linhas["bom"]["veredito"] == "melhor"
    assert linhas["copia"]["veredito"] == "igual"


def tabela(n_por_ano=150, anos=range(2016, 2023), seed=4):
    rng = np.random.default_rng(seed)
    t = pd.DataFrame({"season": np.repeat(list(anos), n_por_ano)})
    t["x"] = rng.normal(size=len(t))
    t["home_win"] = (t["x"] + rng.normal(size=len(t)) > 0).astype(int)
    return t


def test_previsao_de_uma_temporada_nao_depende_do_futuro():
    t = tabela()
    p = prever_por_temporada(t, ["x"], primeira_teste=2018)
    adulterada = t.copy()
    adulterada.loc[adulterada["season"] >= 2021, "home_win"] = 1 - adulterada["home_win"]
    q = prever_por_temporada(adulterada, ["x"], primeira_teste=2018)
    temporada = t.loc[p.index, "season"]
    ate_2021 = p.index[temporada <= 2021]  # 2021 treina só com anos < 2021, que não foram alterados
    assert np.allclose(p.loc[ate_2021], q.loc[ate_2021])
    em_2022 = p.index[temporada == 2022]  # 2022 treina com 2021 já alterado, então muda
    assert not np.allclose(p.loc[em_2022], q.loc[em_2022])


def test_sempre_a_casa_e_a_taxa_das_temporadas_anteriores():
    t = tabela()
    p = prever_por_temporada(t, None, primeira_teste=2019)
    esperado = t[t["season"] < 2019]["home_win"].mean()
    assert np.allclose(p[t["season"] == 2019], esperado)


def test_estabilidade_e_persistencia():
    rng = np.random.default_rng(5)
    base = rng.normal(size=32)
    metades = pd.DataFrame({
        "lado": "Ataque", "metrica": "Passe (geral)", "time": range(32),
        "epa_a": base, "epa_b": base + rng.normal(0, 0.05, 32),
        "rank_a": pd.Series(base).rank(ascending=False).astype(int),
        "rank_b": pd.Series(base).rank(ascending=False).astype(int),
        "confianca_a": 0.9,
    })
    assert estabilidade(metades.rename(columns={"epa_a": "x_a", "epa_b": "x_b"}), "x") > 0.95
    r = persistencia(metades, confianca_minima=0.75)
    assert r["forca_so_ranking"]["mantem"] == 1.0  # ranking idêntico nas duas metades
    assert r["fraqueza_com_confianca"]["casos"] == 0  # confiança 0,9 nunca vale como fraqueza


def test_bootstrap_por_grupos_alarga_o_intervalo_quando_os_jogos_se_parecem():
    rng = np.random.default_rng(6)
    grupos = np.repeat(np.arange(60), 10)                      # 60 semanas de 10 jogos
    efeito_da_semana = np.repeat(rng.normal(0, 0.3, 60), 10)   # jogos da mesma semana andam juntos
    d = efeito_da_semana + rng.normal(0, 0.1, 600)
    solto = diferenca_com_ic(d, np.zeros(600))
    em_blocos = diferenca_com_ic(d, np.zeros(600), grupos=grupos)
    assert (em_blocos["alto"] - em_blocos["baixo"]) > 1.5 * (solto["alto"] - solto["baixo"])
    assert em_blocos["valor"] == pytest.approx(solto["valor"])


def test_diferenca_epa_acha_o_efeito_e_respeita_a_incerteza():
    rng = np.random.default_rng(7)
    jogadas = pd.DataFrame({"game_id": np.repeat(np.arange(200), 30), "tipo": rng.uniform(size=6000) < 0.3})
    jogadas["epa"] = rng.normal(0.05, 1.2, 6000) + 0.2 * jogadas["tipo"]
    r = diferenca_epa(jogadas, "tipo")
    assert r["baixo"] < 0.2 < r["alto"]          # o efeito verdadeiro está dentro do intervalo
    assert r["baixo"] > 0                         # e a diferença é detectada
    assert r["jogadas_com"] + r["jogadas_sem"] == 6000
    sem_efeito = jogadas.assign(epa=rng.normal(0.05, 1.2, 6000))
    r0 = diferenca_epa(sem_efeito, "tipo")
    assert r0["baixo"] < 0 < r0["alto"]           # sem efeito, o intervalo inclui o zero
