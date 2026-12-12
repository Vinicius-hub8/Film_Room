import numpy as np
import pandas as pd
import pytest

from film_room import modelo
from film_room.modelo import (
    FEATURES,
    FEATURES_LESOES,
    adicionar_confrontos,
    avaliar_por_temporada,
    contribuicoes,
    pontos_percentuais,
    treinar,
)

COLUNAS_TIME = ["ataque_passe", "ataque_corrida", "defesa_passe", "defesa_corrida"]


def tabela_falsa(temporadas=range(2018, 2024), por_temporada=120, seed=0):
    """Tabela de jogos inventada, com um sinal fraco para o modelo aprender."""
    rng = np.random.default_rng(seed)
    n = len(list(temporadas)) * por_temporada
    t = pd.DataFrame({"season": np.repeat(list(temporadas), por_temporada)})
    for lado in ("casa", "fora"):
        for c in COLUNAS_TIME:
            t[f"{lado}_{c}"] = rng.normal(0, 0.1, n)
        t[f"{lado}_qb_fora"] = rng.integers(0, 2, n).astype(float)
        t[f"{lado}_les_ataque"] = rng.uniform(0, 1, n)
        t[f"{lado}_les_defesa"] = rng.uniform(0, 1, n)
    forca = (t["casa_ataque_passe"] + t["fora_defesa_passe"]) - (t["fora_ataque_passe"] + t["casa_defesa_passe"])
    t["margem"] = forca * 40 + rng.normal(0, 10, n)
    t["venceu_casa"] = (t["margem"] > 0).astype(int)
    return t


def test_confronto_soma_ataque_com_defesa_do_adversario():
    t = tabela_falsa(por_temporada=5)
    c = adicionar_confrontos(t)
    esperado = t["casa_ataque_passe"] + t["fora_defesa_passe"]
    assert np.allclose(c["casa_passe"], esperado)
    esperado = t["fora_ataque_corrida"] + t["casa_defesa_corrida"]
    assert np.allclose(c["fora_corrida"], esperado)


def test_pontos_percentuais_somam_a_diferenca_entre_final_e_base():
    t = tabela_falsa()
    clf, _ = treinar(t)
    amostra = adicionar_confrontos(t.head(30))
    p_base, p_final, pontos = pontos_percentuais(clf, amostra)
    assert np.allclose(pontos.sum(axis=1), (p_final - p_base) * 100, atol=1e-6)
    # e p_final é a mesma probabilidade que o modelo daria sozinho
    assert np.allclose(p_final, clf.predict_proba(amostra[FEATURES])[:, 1])


def test_sem_lesao_o_fator_de_lesao_nao_pesa():
    t = tabela_falsa()
    clf, _ = treinar(t)
    amostra = adicionar_confrontos(t.head(10)).copy()
    for c in FEATURES_LESOES:
        amostra[c] = 0.0
    c = contribuicoes(clf, amostra)
    colunas_lesao = [FEATURES.index(f) for f in FEATURES_LESOES]
    assert np.allclose(c[:, colunas_lesao], 0.0)


def test_avaliacao_nunca_treina_com_a_temporada_testada(monkeypatch):
    """Garante o teste fora da amostra: ao prever o ano X, só entram anos menores que X."""
    t = tabela_falsa()
    treinos = []

    class Gravador:
        def fit(self, X, y):
            treinos.append(set(t.loc[X.index, "season"]))
            return self

        def predict_proba(self, X):
            return np.full((len(X), 2), 0.5)

        def predict(self, X):
            return np.zeros(len(X))

    monkeypatch.setattr(modelo, "_modelos", lambda: (Gravador(), Gravador()))
    resultado = avaliar_por_temporada(t, primeira_teste=2021)

    assert list(resultado.index) == [2021, 2022, 2023]
    # _modelos devolve (classificador, regressor): cada ano gera dois treinos
    for ano, (clf_anos, reg_anos) in zip(resultado.index, zip(treinos[0::2], treinos[1::2])):
        assert max(clf_anos) < ano
        assert max(reg_anos) < ano


def test_modelo_aprende_algo_melhor_que_o_chute_da_casa():
    t = tabela_falsa(por_temporada=250)
    r = avaliar_por_temporada(t, primeira_teste=2021)
    assert (r["acerto_modelo"] > r["acerto_baseline"]).all()
