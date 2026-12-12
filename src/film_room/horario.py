"""Converte o horário dos jogos (fuso do leste dos EUA, como vem no nflverse) para Brasília.

Sem depender de banco de fusos horários (no Windows ele precisa de um pacote à parte): o horário de
verão dos EUA vai do segundo domingo de março ao primeiro domingo de novembro, e Brasília fica em
UTC-3 o ano todo desde 2019.
"""
from datetime import date, datetime, timedelta

ET_PADRAO = -5    # leste dos EUA fora do horário de verão
ET_VERAO = -4
BRASILIA = -3


def _nth_domingo(ano: int, mes: int, n: int) -> date:
    d = date(ano, mes, 1)
    d += timedelta(days=(6 - d.weekday()) % 7)  # primeiro domingo
    return d + timedelta(weeks=n - 1)


def _verao_nos_eua(dia: date) -> bool:
    return _nth_domingo(dia.year, 3, 2) <= dia < _nth_domingo(dia.year, 11, 1)


def para_brasilia(gameday, gametime):
    """Devolve (data 'AAAA-MM-DD', hora 'HH:MM') em Brasília, a partir da data e hora no leste dos EUA."""
    if gametime is None or str(gametime) in ("", "nan", "None"):
        return str(gameday)[:10], None
    dia = datetime.strptime(str(gameday)[:10], "%Y-%m-%d").date()
    h, m = str(gametime).split(":")[:2]
    local = datetime(dia.year, dia.month, dia.day, int(h), int(m))
    et = ET_VERAO if _verao_nos_eua(dia) else ET_PADRAO
    br = local + timedelta(hours=BRASILIA - et)
    return br.strftime("%Y-%m-%d"), br.strftime("%H:%M")
