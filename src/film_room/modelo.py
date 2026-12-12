"""Modelo de previsão de jogos da NFL: baseline, regressão logística e avaliação por temporada."""
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import accuracy_score, log_loss, mean_absolute_error
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

# Confrontos: o ataque de um time contra a defesa do outro.
# Como a defesa é medida em EPA permitido (maior = pior), SOMAMOS: ataque forte + defesa fraca = vantagem.
FEATURES_BASE = ["casa_passe", "casa_corrida", "fora_passe", "fora_corrida"]
# Lesões: QB titular fora (0 ou 1) e desfalques ponderados pelo peso de cada jogador no time.
FEATURES_LESOES = ["casa_qb_fora", "fora_qb_fora", "casa_les_ataque", "fora_les_ataque",
                   "casa_les_defesa", "fora_les_defesa"]
FEATURES = FEATURES_BASE + FEATURES_LESOES


def adicionar_confrontos(t: pd.DataFrame) -> pd.DataFrame:
    t = t.copy()
    t["casa_passe"] = t["casa_ataque_passe"] + t["fora_defesa_passe"]
    t["casa_corrida"] = t["casa_ataque_corrida"] + t["fora_defesa_corrida"]
    t["fora_passe"] = t["fora_ataque_passe"] + t["casa_defesa_passe"]
    t["fora_corrida"] = t["fora_ataque_corrida"] + t["casa_defesa_corrida"]
    return t


def _modelos():
    clf = make_pipeline(StandardScaler(), LogisticRegression(C=0.5, max_iter=1000))
    reg = make_pipeline(StandardScaler(), Ridge(alpha=50.0))
    return clf, reg


def avaliar_por_temporada(t: pd.DataFrame, primeira_teste: int, features=None) -> pd.DataFrame:
    """Para cada temporada a partir de `primeira_teste`: treina nas anteriores e testa nela.

    `features` permite comparar conjuntos (ex.: FEATURES_BASE contra FEATURES com lesões).
    """
    features = features or FEATURES
    t = adicionar_confrontos(t)
    linhas = []
    for ano in sorted(t["season"].unique()):
        if ano < primeira_teste:
            continue
        treino, teste = t[t["season"] < ano], t[t["season"] == ano]
        clf, reg = _modelos()
        clf.fit(treino[features], treino["venceu_casa"])
        reg.fit(treino[features], treino["margem"])

        p = clf.predict_proba(teste[features])[:, 1]
        p_base = np.full(len(teste), treino["venceu_casa"].mean())
        linhas.append({
            "temporada": ano,
            "jogos": len(teste),
            "acerto_baseline": accuracy_score(teste["venceu_casa"], p_base >= 0.5),
            "acerto_modelo": accuracy_score(teste["venceu_casa"], p >= 0.5),
            "logloss_baseline": log_loss(teste["venceu_casa"], p_base),
            "logloss_modelo": log_loss(teste["venceu_casa"], p),
            "mae_margem_baseline": mean_absolute_error(teste["margem"], np.full(len(teste), treino["margem"].mean())),
            "mae_margem_modelo": mean_absolute_error(teste["margem"], reg.predict(teste[features])),
        })
    return pd.DataFrame(linhas).set_index("temporada")


def treinar(t: pd.DataFrame):
    """Treina com todos os jogos da tabela e devolve (classificador, regressor)."""
    t = adicionar_confrontos(t)
    clf, reg = _modelos()
    clf.fit(t[FEATURES], t["venceu_casa"])
    reg.fit(t[FEATURES], t["margem"])
    return clf, reg


def prever(clf, reg, linha: pd.DataFrame) -> dict:
    """Probabilidade de vitória da casa e margem esperada para 1 jogo (DataFrame de 1 linha)."""
    linha = adicionar_confrontos(linha)
    return {
        "prob_casa": float(clf.predict_proba(linha[FEATURES])[0, 1]),
        "margem_esperada": float(reg.predict(linha[FEATURES])[0]),
    }


def contribuicoes(clf, X: pd.DataFrame) -> np.ndarray:
    """Peso de cada fator na previsão de cada linha (positivo favorece a casa).

    Os confrontos são medidos contra a média da liga. As lesões são medidas contra "ninguém
    desfalcado": sem isso, a ausência de lesão viraria um fator a favor do time.
    """
    scaler = clf.named_steps["standardscaler"]
    logit = clf.named_steps["logisticregression"]
    z = scaler.transform(X[FEATURES])
    for k, nome in enumerate(FEATURES):
        if nome in FEATURES_LESOES:
            z[:, k] += scaler.mean_[k] / scaler.scale_[k]
    return z * logit.coef_[0]


def pontos_percentuais(clf, X: pd.DataFrame):
    """Traduz o peso de cada fator em pontos percentuais sobre a chance de a casa vencer.

    Devolve (p_base, p_final, pontos):
      p_base:  chance da casa com dois times médios e sem lesões (o efeito de jogar em casa);
      p_final: chance prevista para o jogo (a mesma de predict_proba);
      pontos:  quanto cada fator move a chance da casa, em pontos percentuais. A soma dos
               pontos é exatamente p_final - p_base.
    """
    scaler = clf.named_steps["standardscaler"]
    logit = clf.named_steps["logisticregression"]
    c = contribuicoes(clf, X)

    base = float(logit.intercept_[0])
    for k, nome in enumerate(FEATURES):
        if nome in FEATURES_LESOES:
            base -= logit.coef_[0][k] * scaler.mean_[k] / scaler.scale_[k]

    sig = lambda x: 1.0 / (1.0 + np.exp(-x))
    l_final = base + c.sum(axis=1)
    p0, pf = sig(base), sig(l_final)
    dif = l_final - base
    grande = np.abs(dif) > 1e-6
    inclinacao = np.where(grande, (pf - p0) / np.where(grande, dif, 1.0), p0 * (1 - p0))
    return float(p0), pf, c * inclinacao[:, None] * 100


def explicar(clf, linha: pd.DataFrame) -> pd.Series:
    """Contribuição de cada fator para a previsão (positivo favorece a casa)."""
    linha = adicionar_confrontos(linha)
    return pd.Series(contribuicoes(clf, linha)[0], index=FEATURES).sort_values()
