import numpy as np
import pandas as pd

from film_room.filtros import sem_garbage_time
from film_room.perfil import MIN_JOGADAS, perfil, ranking_da_liga

TIMES = list("ABCDEFGHIJKL")


def liga_falsa(extra_a=0.35, seed=0):
    """Passes de uma liga inventada: o time A tem ataque excelente, o L poucas jogadas, os outros são iguais."""
    rng = np.random.default_rng(seed)
    linhas, jogo = [], 0
    for casa in TIMES:
        for fora in TIMES:
            if casa == fora:
                continue
            jogo += 1
            for ataque, defesa in ((casa, fora), (fora, casa)):
                n = 6 if ataque == "L" else 30
                efeito = extra_a if ataque == "A" else 0.0
                for k in range(n):
                    linhas.append({"game_id": f"g{jogo}", "play_id": k, "posteam": ataque, "defteam": defesa,
                                   "epa": rng.normal(efeito, 1.2), "pass": 1, "rush": 0, "down": 1 + k % 3})
    return pd.DataFrame(linhas)


def test_o_melhor_ataque_vira_forca_com_confianca_alta():
    df = liga_falsa()
    t = perfil(df, "A", ranking=ranking_da_liga(df))
    geral = t[t["metrica"] == "Passe (geral)"].iloc[0]
    assert geral["rank"] == 1
    assert geral["classe"] == "FORÇA"
    assert geral["confianca"] > 0.9
    assert geral["epa_bruto"] > geral["liga"]


def test_time_comum_nao_vira_forca_nem_fraqueza_por_sorte():
    df = liga_falsa()
    ranking = ranking_da_liga(df)
    classes = [perfil(df, t, ranking=ranking)["classe"].iloc[0] for t in "BCDEFGH"]
    assert classes.count("neutro") >= 5  # no máximo um ou dois com sorte de amostra


def test_time_com_poucas_jogadas_fica_fora_do_ranking():
    df = liga_falsa()
    assert df[df["posteam"] == "L"].shape[0] < MIN_JOGADAS * 12  # confere o cenário
    r = ranking_da_liga(df)
    ataque_l = r[(r["lado"] == "Ataque") & (r["time"] == "L")]
    assert ataque_l.empty or (ataque_l["jogadas"] >= MIN_JOGADAS).all()


def test_o_ranking_ajustado_e_encolhido_para_a_media():
    df = liga_falsa()
    r = ranking_da_liga(df)
    a = r[(r["lado"] == "Ataque") & (r["metrica"] == "Passe (geral)") & (r["time"] == "A")].iloc[0]
    # o ajuste puxa para a média da liga: o EPA ajustado do melhor time fica entre a média e o bruto
    assert a["liga"] < a["epa"] <= a["epa_bruto"] + 1e-9


def test_filtro_tira_garbage_time_ajoelhada_e_spike():
    df = pd.DataFrame({"wp": [0.5, 0.97, 0.02, 0.6, 0.6], "qb_kneel": [0, 0, 0, 1, 0], "qb_spike": [0, 0, 0, 0, 1]})
    assert list(sem_garbage_time(df).index) == [0]


def test_filtro_sem_colunas_nao_quebra():
    df = pd.DataFrame({"epa": [0.1, 0.2]})
    assert len(sem_garbage_time(df)) == 2
