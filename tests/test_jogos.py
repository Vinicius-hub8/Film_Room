import numpy as np
import pandas as pd
import pytest

from film_room.jogos import ajustar_pelo_adversario


def stats_pequenas():
    """4 times, 2 semanas: semana 1 A-B e C-D; semana 2 A-C e B-D."""
    linhas = [
        # game_id, time, semana, ataque_passe, ataque_corrida, defesa_passe, defesa_corrida
        ("g1", "A", 1, 0.2, 0.0, 0.1, 0.0), ("g1", "B", 1, 0.0, 0.0, -0.1, 0.0),
        ("g2", "C", 1, 0.0, 0.0, 0.3, 0.0), ("g2", "D", 1, 0.0, 0.0, -0.3, 0.0),
        ("g3", "A", 2, 0.5, 0.0, 0.0, 0.0), ("g3", "C", 2, 0.0, 0.0, 0.0, 0.0),
        ("g4", "B", 2, 0.0, 0.0, 0.0, 0.0), ("g4", "D", 2, 0.0, 0.0, 0.0, 0.0),
    ]
    stats = pd.DataFrame(linhas, columns=["game_id", "time", "semana", "ataque_passe", "ataque_corrida", "defesa_passe", "defesa_corrida"])
    stats["temporada"] = 2020
    calendario = pd.DataFrame({"game_id": ["g1", "g2", "g3", "g4"], "home_team": ["A", "C", "A", "B"], "away_team": ["B", "D", "C", "D"]})
    return stats, calendario


def test_desconta_a_defesa_que_o_adversario_mostrou_antes_do_jogo():
    stats, calendario = stats_pequenas()
    r = ajustar_pelo_adversario(stats, calendario).set_index(["game_id", "time"])
    # Na semana 2, o time C vinha cedendo +0,3 de EPA de passe e a liga cedia 0,0 em média:
    # os +0,5 do ataque de A contra C valem, na verdade, +0,2.
    assert r.loc[("g3", "A"), "ataque_passe"] == pytest.approx(0.2)


def test_na_primeira_semana_nao_ha_o_que_descontar():
    stats, calendario = stats_pequenas()
    r = ajustar_pelo_adversario(stats, calendario).set_index(["game_id", "time"])
    assert r.loc[("g1", "A"), "ataque_passe"] == pytest.approx(0.2)  # sem histórico do adversário, fica igual


def test_o_ajuste_nao_usa_o_proprio_jogo():
    stats, calendario = stats_pequenas()
    alterado = stats.copy()
    alterado.loc[(alterado["game_id"] == "g3") & (alterado["time"] == "C"), "defesa_passe"] = 9.9  # só o jogo g3 muda
    a = ajustar_pelo_adversario(stats, calendario).set_index(["game_id", "time"])
    b = ajustar_pelo_adversario(alterado, calendario).set_index(["game_id", "time"])
    assert a.loc[("g3", "A"), "ataque_passe"] == pytest.approx(b.loc[("g3", "A"), "ataque_passe"])
