"""Avaliação honesta dos modelos: quanto cada parte acrescenta, com margem de erro.

Tudo aqui é teste fora da amostra: o modelo de cada temporada é treinado só com as anteriores. As
diferenças entre modelos vêm com intervalo de confiança de 95% (bootstrap pareado, sorteando semanas inteiras de jogos): se o
intervalo inclui o zero, não dá para dizer que um modelo é melhor que o outro.

Gera o web/public/avaliacao.json que a aba "Desempenho do modelo" mostra (veja gerar_avaliacao).
"""
import json
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import spearmanr
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

N_BOOTSTRAP = 2000
PRIMEIRA_TEMPORADA = 2016          # primeira temporada testada nos modelos que usam só a linha e o Elo
PRIMEIRA_TEMPORADA_EPA = 2018      # os modelos de EPA e lesões treinam em 2016 e 2017 antes do primeiro teste
PRIMEIRA_TEMPORADA_FTN = 2022      # o charting da FTN (play action, motion, blitz) só existe daqui para frente


# ----------------------------------------------------------------------------
# Métricas e margem de erro
# ----------------------------------------------------------------------------
def _por_jogo(y, p):
    """Acerto (0 ou 1) e log-loss de cada jogo."""
    y = np.asarray(y, dtype=float)
    p = np.clip(np.asarray(p, dtype=float), 1e-6, 1 - 1e-6)
    acerto = ((p >= 0.5) == (y == 1)).astype(float)
    logloss = -(y * np.log(p) + (1 - y) * np.log(1 - p))
    return acerto, logloss


def metricas(y, p) -> dict:
    """Acerto, log-loss e Brier (menor é melhor nos dois últimos)."""
    acerto, logloss = _por_jogo(y, p)
    brier = (np.asarray(p, dtype=float) - np.asarray(y, dtype=float)) ** 2
    return {"acerto": float(acerto.mean()), "logloss": float(logloss.mean()), "brier": float(brier.mean())}


def diferenca_com_ic(a, b, n: int = N_BOOTSTRAP, seed: int = 0, grupos=None) -> dict:
    """Média de (a - b), jogo a jogo, com intervalo de confiança de 95% por bootstrap pareado.

    Com `grupos` (um rótulo por jogo, por exemplo temporada e semana), o sorteio é de grupos inteiros em vez de
    jogos soltos. Jogos da mesma semana se parecem (mesmo clima de lesões, mesmas linhas de mercado), então
    sortear jogos soltos faz o intervalo sair estreito demais.
    """
    d = np.asarray(a, dtype=float) - np.asarray(b, dtype=float)
    rng = np.random.default_rng(seed)
    if grupos is None:
        medias = d[rng.integers(0, len(d), size=(n, len(d)))].mean(axis=1)
    else:
        _, codigos = np.unique(np.asarray(grupos), return_inverse=True)
        somas = np.bincount(codigos, weights=d)
        tamanhos = np.bincount(codigos).astype(float)
        sorteio = rng.integers(0, len(somas), size=(n, len(somas)))
        medias = somas[sorteio].sum(axis=1) / tamanhos[sorteio].sum(axis=1)
    return {"valor": float(d.mean()), "baixo": float(np.percentile(medias, 2.5)), "alto": float(np.percentile(medias, 97.5))}


def veredito(dif_logloss: dict) -> str:
    """Compara com a referência pelo log-loss: 'melhor', 'pior' ou 'igual' (intervalo inclui o zero)."""
    if dif_logloss["alto"] < 0:
        return "melhor"
    if dif_logloss["baixo"] > 0:
        return "pior"
    return "igual"


def comparar(y, previsoes: dict, nomes: dict, referencia: str, grupos=None) -> list:
    """Uma linha por modelo, com as métricas e a diferença para a referência (com intervalo de confiança).

    `grupos`: ver diferenca_com_ic."""
    y = np.asarray(y, dtype=float)
    ref_acerto, ref_logloss = _por_jogo(y, previsoes[referencia])
    linhas = []
    for id_, p in previsoes.items():
        acerto, logloss = _por_jogo(y, p)
        linha = {"id": id_, "nome": nomes[id_], "jogos": int(len(y)), **{k: round(v, 4) for k, v in metricas(y, p).items()},
                 "referencia": id_ == referencia, "dif_logloss": None, "dif_acerto": None, "veredito": None}
        if id_ != referencia:
            dl, da = diferenca_com_ic(logloss, ref_logloss, grupos=grupos), diferenca_com_ic(acerto, ref_acerto, grupos=grupos)
            linha["dif_logloss"] = {k: round(v, 4) for k, v in dl.items()}
            linha["dif_acerto"] = {k: round(v, 4) for k, v in da.items()}
            linha["veredito"] = veredito(dl)
        linhas.append(linha)
    return linhas


# ----------------------------------------------------------------------------
# Previsões fora da amostra
# ----------------------------------------------------------------------------
def prever_por_temporada(t: pd.DataFrame, features: list, primeira_teste: int, alvo: str = "home_win",
                         coluna_ano: str = "season", ate: int = None) -> pd.Series:
    """Probabilidade de a casa vencer em cada jogo, com o modelo treinado SÓ nas temporadas anteriores.

    features=None devolve a taxa de vitórias da casa nas temporadas anteriores (o "sempre a casa").
    Devolve uma Series alinhada ao índice de `t`, só com as temporadas de `primeira_teste` a `ate`.
    """
    partes = []
    for ano in sorted(t[coluna_ano].unique()):
        if ano < primeira_teste or (ate is not None and ano > ate):
            continue
        treino, teste = t[t[coluna_ano] < ano], t[t[coluna_ano] == ano]
        if features is None:
            p = np.full(len(teste), treino[alvo].mean())
        else:
            modelo = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)).fit(treino[features], treino[alvo])
            p = modelo.predict_proba(teste[features])[:, 1]
        partes.append(pd.Series(p, index=teste.index))
    return pd.concat(partes)


NOMES_LINHA = {
    "casa": "Sempre a casa",
    "sem_linha": "Sem a linha de aposta (Elo, forma e descanso)",
    "so_linha": "Só a linha de aposta",
    "completo": "Modelo completo (linha, Elo, forma e descanso)",
    "mercado": "Chance implícita nas odds (mercado)",
}

NOMES_EPA = {
    "linha": "Só a linha de aposta",
    "linha_epa": "Linha + EPA dos confrontos",
    "linha_lesoes": "Linha + lesões",
    "linha_epa_lesoes": "Linha + EPA + lesões",
    "epa_lesoes": "EPA + lesões, sem a linha (segunda leitura)",
}


def avaliar_modelos_da_linha(jogos: pd.DataFrame, S: dict, ano_final: int) -> dict:
    """Quanto Elo, forma e descanso acrescentam à linha de aposta (todas as temporadas de 2016 em diante)."""
    from film_room import fatorcasa as fc

    t = S["tabela"].dropna(subset=fc.FEATS_FULL).reset_index(drop=True)
    previsoes = {
        "casa": prever_por_temporada(t, None, PRIMEIRA_TEMPORADA, ate=ano_final),
        "sem_linha": prever_por_temporada(t, fc.FEATS_BASE, PRIMEIRA_TEMPORADA, ate=ano_final),
        "so_linha": prever_por_temporada(t, ["spread_line"], PRIMEIRA_TEMPORADA, ate=ano_final),
        "completo": prever_por_temporada(t, fc.FEATS_FULL, PRIMEIRA_TEMPORADA, ate=ano_final),
    }
    mercado = jogos.set_index("game_id").apply(lambda r: fc.prob_do_mercado(r["home_moneyline"], r["away_moneyline"]), axis=1)
    d = pd.DataFrame(previsoes).assign(game_id=t["game_id"], tipo=t["game_type"], y=t["home_win"],
                                       semana=t["season"] * 100 + t["week"]).dropna(subset=["casa"])
    d["mercado"] = d["game_id"].map(mercado).astype(float)
    d = d[(d["tipo"] == "REG")].dropna(subset=["mercado"])  # só temporada regular e jogos com odds
    linhas = comparar(d["y"], {k: d[k] for k in NOMES_LINHA}, NOMES_LINHA, referencia="so_linha", grupos=d["semana"])
    return {"de": PRIMEIRA_TEMPORADA, "ate": ano_final, "jogos": int(len(d)), "referencia": "so_linha", "modelos": linhas}


def avaliar_modelos_epa(S: dict, ano_final: int) -> dict:
    """O EPA dos confrontos e as lesões acrescentam algo à linha? Mesmos jogos e mesmo treino para todos."""
    from film_room import fatorcasa as fc
    from film_room.jogos import tabela_jogos
    from film_room.modelo import FEATURES, FEATURES_BASE, FEATURES_LESOES, adicionar_confrontos

    tj = adicionar_confrontos(tabela_jogos(range(PRIMEIRA_TEMPORADA, ano_final + 1)))
    linha = S["tabela"][["game_id", "spread_line"]]
    d = tj.merge(linha, on="game_id").dropna(subset=["spread_line"]).reset_index(drop=True)
    variantes = {
        "linha": ["spread_line"],
        "linha_epa": ["spread_line"] + FEATURES_BASE,
        "linha_lesoes": ["spread_line"] + FEATURES_LESOES,
        "linha_epa_lesoes": ["spread_line"] + FEATURES,
        "epa_lesoes": FEATURES,
    }
    previsoes = {k: prever_por_temporada(d, f, PRIMEIRA_TEMPORADA_EPA, alvo="venceu_casa", ate=ano_final) for k, f in variantes.items()}
    y = d.loc[previsoes["linha"].index, "venceu_casa"]
    semana = d.loc[y.index, "season"] * 100 + d.loc[y.index, "week"]
    linhas = comparar(y, previsoes, NOMES_EPA, referencia="linha", grupos=semana)
    return {"de": PRIMEIRA_TEMPORADA_EPA, "ate": ano_final, "jogos": int(len(y)), "referencia": "linha", "modelos": linhas}


# ----------------------------------------------------------------------------
# Diferença de EPA entre dois tipos de jogada (para os notebooks)
# ----------------------------------------------------------------------------
def diferenca_epa(jogadas: pd.DataFrame, coluna: str, n: int = N_BOOTSTRAP, seed: int = 0) -> dict:
    """EPA médio das jogadas em que `coluna` é verdadeira menos o das outras, com intervalo de confiança de 95%.

    O sorteio é de jogos inteiros: as jogadas de uma mesma partida compartilham clima, adversário e placar,
    então tratá-las como independentes deixaria o intervalo estreito demais. Mostra associação, não causa:
    quem usa play action ou motion nem sempre o faz nas mesmas situações das demais jogadas.
    """
    d = jogadas.assign(_sim=jogadas[coluna].fillna(False).astype(bool))
    g = d.groupby(["game_id", "_sim"])["epa"].agg(["sum", "count"]).unstack(fill_value=0)
    s_sim, c_sim = g[("sum", True)].values, g[("count", True)].values
    s_nao, c_nao = g[("sum", False)].values, g[("count", False)].values
    sorteio = np.random.default_rng(seed).integers(0, len(g), size=(n, len(g)))
    difs = s_sim[sorteio].sum(axis=1) / c_sim[sorteio].sum(axis=1) - s_nao[sorteio].sum(axis=1) / c_nao[sorteio].sum(axis=1)
    valor = s_sim.sum() / c_sim.sum() - s_nao.sum() / c_nao.sum()
    return {"epa_com": float(s_sim.sum() / c_sim.sum()), "epa_sem": float(s_nao.sum() / c_nao.sum()),
            "jogadas_com": int(c_sim.sum()), "jogadas_sem": int(c_nao.sum()), "diferenca": float(valor),
            "baixo": float(np.percentile(difs, 2.5)), "alto": float(np.percentile(difs, 97.5))}


# ----------------------------------------------------------------------------
# Quanto confiar nas forças e fraquezas (perfil.py)
# ----------------------------------------------------------------------------
def metades_do_ranking(df: pd.DataFrame, limpar: bool = False) -> pd.DataFrame:
    """Ranking feito só com as semanas pares e só com as ímpares, lado a lado (para medir o que se repete)."""
    from film_room.perfil import ranking_da_liga

    a = ranking_da_liga(df[df["week"] % 2 == 0], limpar=limpar)
    b = ranking_da_liga(df[df["week"] % 2 == 1], limpar=limpar)
    return a.merge(b, on=["lado", "metrica", "time"], suffixes=("_a", "_b"))


def estabilidade(metades: pd.DataFrame, coluna: str) -> float:
    """Correlação (Spearman) média entre as duas metades: 1 = ranking idêntico, 0 = pura sorte."""
    grupos = ["lado", "metrica"] + (["ano"] if "ano" in metades.columns else [])  # cada temporada à parte
    cs = [spearmanr(g[coluna + "_a"], g[coluna + "_b"])[0] for _, g in metades.groupby(grupos) if len(g) >= 10]
    return float(np.nanmean(cs))


def persistencia(metades: pd.DataFrame, confianca_minima: float) -> dict:
    """Dos times marcados como força ou fraqueza numa metade da temporada, quantos continuam do mesmo lado na outra.

    O acaso daria 50%. Compara a regra só pelo ranking com a regra do app (ranking E confiança).
    """
    from film_room.perfil import BASE, TOP

    def mantem(sel, lado_bom):
        if len(sel) == 0:
            return {"casos": 0, "mantem": None}
        ok = (sel["rank_b"] <= 16) if lado_bom else (sel["rank_b"] >= 17)
        return {"casos": int(len(sel)), "mantem": round(float(ok.mean()), 3)}

    forca = metades["rank_a"] <= TOP
    fraqueza = metades["rank_a"] >= BASE
    return {
        "forca_so_ranking": mantem(metades[forca], True),
        "forca_com_confianca": mantem(metades[forca & (metades["confianca_a"] >= confianca_minima)], True),
        "fraqueza_so_ranking": mantem(metades[fraqueza], False),
        "fraqueza_com_confianca": mantem(metades[fraqueza & (metades["confianca_a"] <= 1 - confianca_minima)], False),
    }


def avaliar_perfis(anos) -> dict:
    """Estabilidade do ranking de forças e fraquezas e quanto a confiança ajuda, nas temporadas `anos`."""
    from film_room.data import carregar_temporada
    from film_room.perfil import CONFIANCA_MINIMA

    sem, com = [], []
    for ano in anos:
        df = carregar_temporada(ano)
        sem.append(metades_do_ranking(df, limpar=False).assign(ano=ano))
        com.append(metades_do_ranking(df, limpar=True).assign(ano=ano))
    sem, com = pd.concat(sem), pd.concat(com)
    return {
        "temporadas": list(anos),
        "estabilidade": {
            "sem_filtro": {"epa_bruto": round(estabilidade(sem, "epa_bruto"), 3), "epa_ajustado": round(estabilidade(sem, "epa"), 3)},
            "com_filtro_garbage_time": {"epa_bruto": round(estabilidade(com, "epa_bruto"), 3), "epa_ajustado": round(estabilidade(com, "epa"), 3)},
        },
        "persistencia": persistencia(sem, CONFIANCA_MINIMA),
        "confianca_minima": CONFIANCA_MINIMA,
    }


# ----------------------------------------------------------------------------
# Arquivo que o site lê
# ----------------------------------------------------------------------------
def gerar_avaliacao(ano_atual: int, destino: str) -> dict:
    """Grava o avaliacao.json com as temporadas fechadas (até ano_atual - 1)."""
    from film_room import fatorcasa as fc

    ano_final = ano_atual - 1
    jogos = fc.carregar_jogos(ano_atual)
    S = fc.construir(jogos)
    saida = {
        "atualizado": date.today().isoformat(),
        "ano_final": ano_final,
        "modelos_linha": avaliar_modelos_da_linha(jogos, S, ano_final),
        "modelos_epa": avaliar_modelos_epa(S, ano_final),
        "perfis": avaliar_perfis(range(max(PRIMEIRA_TEMPORADA_FTN, ano_final - 3), ano_final + 1)),
    }
    Path(destino).write_text(json.dumps(saida, ensure_ascii=False), encoding="utf-8")
    return saida
