from film_room.horario import para_brasilia


def test_horario_de_verao_dos_eua():
    # Em setembro os EUA estão no horário de verão (UTC-4): 13:00 lá = 14:00 em Brasília.
    assert para_brasilia("2025-09-07", "13:00") == ("2025-09-07", "14:00")


def test_horario_padrao_dos_eua():
    # Em dezembro os EUA estão em UTC-5: 13:00 lá = 15:00 em Brasília.
    assert para_brasilia("2025-12-07", "13:00") == ("2025-12-07", "15:00")


def test_jogo_que_vira_o_dia_em_brasilia():
    assert para_brasilia("2025-12-01", "22:30") == ("2025-12-02", "00:30")


def test_primeiro_domingo_de_novembro_ja_e_horario_padrao():
    # 2 de novembro de 2025 é o dia em que o horário de verão acaba.
    assert para_brasilia("2025-11-02", "13:00") == ("2025-11-02", "15:00")
    assert para_brasilia("2025-11-01", "13:00") == ("2025-11-01", "14:00")


def test_sem_horario_devolve_so_a_data():
    assert para_brasilia("2025-09-07", None) == ("2025-09-07", None)
    assert para_brasilia("2025-09-07", "nan") == ("2025-09-07", None)
