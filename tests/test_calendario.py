import datetime

from film_room.calendario import em_temporada, montar_status, temporada_atual


def d(m, dia):
    return datetime.date(2026, m, dia)


def test_temporada_vira_em_12_de_setembro():
    assert temporada_atual(d(9, 11)) == 2025
    assert temporada_atual(d(9, 12)) == 2026
    assert temporada_atual(d(12, 31)) == 2026
    assert temporada_atual(d(1, 15)) == 2025  # janeiro ainda é a temporada que começou no ano anterior
    assert temporada_atual(d(7, 1)) == 2025   # fora de temporada continua valendo a última


def test_em_temporada_de_setembro_ate_20_de_fevereiro():
    assert em_temporada(d(9, 1)) and em_temporada(d(12, 25)) and em_temporada(d(1, 20))
    assert em_temporada(d(2, 20))
    assert not em_temporada(d(2, 21))
    assert not em_temporada(d(3, 15)) and not em_temporada(d(7, 4)) and not em_temporada(d(8, 31))


def test_status_guarda_quando_o_modo_e_o_que_falhou():
    agora = datetime.datetime(2026, 12, 14, 9, 5, 7, tzinfo=datetime.timezone.utc)
    s = montar_status(agora, 2026, "rapido", ["rotas.json"])
    assert s == {"atualizado_em": "2026-12-14T09:05:07Z", "temporada": 2026, "modo": "rapido", "falhas": ["rotas.json"]}


def test_status_converte_para_utc():
    brasilia = datetime.timezone(datetime.timedelta(hours=-3))
    agora = datetime.datetime(2026, 12, 14, 6, 0, tzinfo=brasilia)
    assert montar_status(agora, 2026, "completo", [])["atualizado_em"] == "2026-12-14T09:00:00Z"
