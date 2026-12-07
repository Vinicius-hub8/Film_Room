"""Modelo de previsão de jogos da NFL: baseline, regressão logística e avaliação por temporada."""
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import accuracy_score, log_loss, mean_absolute_error
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

# Confrontos: o ataque de um time contra a defesa do outro.
# Como a defesa é medida em EPA permitido (maior = pior), SOMAMOS: ataque forte + defesa fraca = vantagem.
FEATURES = ["casa_passe", "casa_corrida", "fora_passe", "fora_corrida"]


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


def avaliar_por_temporada(t: pd.DataFrame, primeira_teste: int) -> pd.DataFrame:
    """Para cada temporada a partir de `primeira_teste`: treina nas anteriores e testa nela."""
    t = adicionar_confrontos(t)
    linhas = []
    for ano in sorted(t["season"].unique()):
        if ano < primeira_teste:
            continue
        treino, teste = t[t["season"] < ano], t[t["season"] == ano]
        clf, reg = _modelos()
        clf.fit(treino[FEATURES], treino["venceu_casa"])
        reg.fit(treino[FEATURES], treino["margem"])

        p = clf.predict_proba(teste[FEATURES])[:, 1]
        p_base = np.full(len(teste), treino["venceu_casa"].mean())
        linhas.append({
            "temporada": ano,
            "jogos": len(teste),
            "acerto_baseline": accuracy_score(teste["venceu_casa"], p_base >= 0.5),
            "acerto_modelo": accuracy_score(teste["venceu_casa"], p >= 0.5),
            "logloss_baseline": log_loss(teste["venceu_casa"], p_base),
            "logloss_modelo": log_loss(teste["venceu_casa"], p),
            "mae_margem_baseline": mean_absolute_error(teste["margem"], np.full(len(teste), treino["margem"].mean())),
            "mae_margem_modelo": mean_absolute_error(teste["margem"], reg.predict(teste[FEATURES])),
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


def explicar(clf, linha: pd.DataFrame) -> pd.Series:
    """Contribuição de cada fator para a previsão (positivo favorece a casa)."""
    linha = adicionar_confrontos(linha)
    scaler, logit = clf.named_steps["standardscaler"], clf.named_steps["logisticregression"]
    z = scaler.transform(linha[FEATURES])[0]
    return pd.Series(z * logit.coef_[0], index=FEATURES).sort_values()
