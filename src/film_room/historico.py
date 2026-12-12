"""Temporadas passadas: o que o modelo teria previsto em cada jogo e quanto ele acertou.

Cada previsão usa só dados anteriores ao jogo (o modelo de cada temporada é treinado nas temporadas
anteriores), então os números são os de um teste de verdade, fora da amostra.
"""
import json
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from film_room import fatorcasa as fc
from film_room.horario import para_brasilia

PRIMEIRA_TEMPORADA = 2016  # a mesma da referência de acerto do projeto Fator Casa
FAIXAS = [(0.50, 0.55), (0.55, 0.60), (0.60, 0.65), (0.65, 0.70), (0.70, 0.75), (0.75, 0.80), (0.80, 1.01)]


def _acertou(prob_casa, placar_casa, placar_fora):
    if placar_casa == placar_fora:
        return None
    return bool((prob_casa >= 0.5) == (placar_casa > placar_fora))


def _logloss(p, y):
    p = np.clip(np.asarray(p, dtype=float), 1e-6, 1 - 1e-6)
    y = np.asarray(y, dtype=float)
    return float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p)))


def gerar_historico(ano_atual: int, pasta: str, forcar: bool = False) -> dict:
    """Grava historico/semanas_AAAA.json de cada temporada passada e o resumo desempenho.json."""
    pasta = Path(pasta)
    (pasta / "historico").mkdir(parents=True, exist_ok=True)

    jogos = fc.carregar_jogos(ano_atual)
    S = fc.construir(jogos)
    k = fc.calibrar_k(S)
    t = S["tabela"].set_index("game_id")

    linhas = []  # uma linha por jogo previsto, de todas as temporadas, para o resumo
    for ano in range(PRIMEIRA_TEMPORADA, ano_atual + 1):
        previsoes = fc.previsoes_temporada(jogos, S, ano, k)
        cal = jogos[jogos["season"] == ano].sort_values(["gameday", "game_id"])  # temporada regular e playoffs
        itens = []
        for r in cal.itertuples():
            p = previsoes.get(r.game_id)
            finalizado = not pd.isna(r.home_score)
            data_br, hora_br = para_brasilia(r.gameday, None if pd.isna(r.gametime) else r.gametime)
            if finalizado and p is not None:
                ok = _acertou(p["prob_casa"], r.home_score, r.away_score)
                linhas.append({
                    "temporada": ano, "tipo": r.game_type, "p": p["prob_casa"], "casa_venceu": int(r.home_score > r.away_score),
                    "empate": r.home_score == r.away_score, "linha": r.spread_line, "mercado": p["mercado"],
                    "com_linha": p["com_linha"], "acertou": ok,
                })
            if ano < ano_atual:
                itens.append({
                    "id": r.game_id, "semana": int(r.week), "tipo": r.game_type, "neutro": r.location == "Neutral",
                    "data": data_br,
                    "hora": hora_br,
                    "casa": r.home_team, "fora": r.away_team, "finalizado": bool(finalizado),
                    "placar": {"casa": int(r.home_score), "fora": int(r.away_score)} if finalizado else None,
                    "previsao": p, "confrontos": None, "lesoes": None, "pos_jogo": None,
                    "acertou": _acertou(p["prob_casa"], r.home_score, r.away_score) if (finalizado and p) else None,
                    "motivo_sem_previsao": None if p else "Sem dados suficientes para prever este jogo.",
                })
        if ano < ano_atual:
            destino = pasta / "historico" / f"semanas_{ano}.json"
            if forcar or not destino.exists():
                destino.write_text(json.dumps({
                    "temporada": ano, "historico": True,
                    "semana_atual": 1, "jogos": itens,
                }, ensure_ascii=False), encoding="utf-8")

    todos = pd.DataFrame(linhas)
    todos = todos[~todos["empate"]].copy()
    d = todos[todos["tipo"] == "REG"].copy()          # resumo da temporada regular
    po = todos[(todos["tipo"] != "REG") & (todos["temporada"] < ano_atual)].copy()  # playoffs passados

    def resumo(x):
        y = x["casa_venceu"].values
        com_mercado = x.dropna(subset=["linha"])
        com_mercado = com_mercado[com_mercado["linha"] != 0]
        odds = x.dropna(subset=["mercado"])
        return {
            "jogos": int(len(x)),
            "acerto_modelo": round(float(x["acertou"].astype(float).mean()), 4),
            "acerto_casa": round(float(y.mean()), 4),
            "acerto_mercado": round(float(((com_mercado["linha"] > 0).astype(int) == com_mercado["casa_venceu"]).mean()), 4)
            if len(com_mercado) else None,
            "logloss_modelo": round(_logloss(x["p"], y), 4),
            "logloss_mercado": round(_logloss(odds["mercado"], odds["casa_venceu"]), 4) if len(odds) else None,
        }

    temporadas = []
    for ano, x in d.groupby("temporada"):
        temporadas.append({"temporada": int(ano), "parcial": bool(ano == ano_atual), **resumo(x)})

    passadas = d[d["temporada"] < ano_atual]
    fav = np.where(passadas["p"] >= 0.5, passadas["p"], 1 - passadas["p"])
    fav_venceu = np.where(passadas["p"] >= 0.5, passadas["casa_venceu"], 1 - passadas["casa_venceu"])
    calibracao = []
    for lo, hi in FAIXAS:
        m = (fav >= lo) & (fav < hi)
        if m.sum() > 0:
            calibracao.append({"de": round(lo * 100), "ate": min(round(hi * 100), 100), "jogos": int(m.sum()),
                               "previsto": round(float(fav[m].mean()), 3), "real": round(float(fav_venceu[m].mean()), 3)})

    nomes_fase = {"WC": "Wild Card", "DIV": "Rodada divisional", "CON": "Final da conferência", "SB": "Super Bowl"}
    por_fase = []
    for tipo in ("WC", "DIV", "CON", "SB"):
        x = po[po["tipo"] == tipo]
        if len(x):
            por_fase.append({"tipo": tipo, "nome": nomes_fase[tipo], **resumo(x)})
    playoffs = {"de": PRIMEIRA_TEMPORADA, "ate": ano_atual - 1, **resumo(po), "por_fase": por_fase} if len(po) else None

    saida = {
        "atualizado": date.today().isoformat(),
        "temporada_atual": ano_atual,
        "temporadas": temporadas,
        "total": {"de": PRIMEIRA_TEMPORADA, "ate": ano_atual - 1, **resumo(passadas)},
        "calibracao": calibracao,
        "playoffs": playoffs,
    }
    (pasta / "desempenho.json").write_text(json.dumps(saida, ensure_ascii=False), encoding="utf-8")
    return saida
