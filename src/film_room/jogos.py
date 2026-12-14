import numpy as np
import pandas as pd
import nflreadpy as nfl
from film_room.data import DATA_DIR
from film_room.filtros import sem_garbage_time
from film_room.lesoes import features_lesoes


def stats_por_time_jogo(ano: int, forcar: bool = False, limpar: bool = False) -> pd.DataFrame:
    """Uma linha por time e jogo (temporada regular) com EPA de ataque e defesa.

    Use forcar=True na temporada em andamento para baixar de novo e pegar as semanas novas.
    limpar=True tira o garbage time e as jogadas de ajoelhada e spike (veja filtros.py).
    """
    cache = DATA_DIR / f"stats_time_jogo_{ano}{'_limpo' if limpar else ''}.parquet"
    if cache.exists() and not forcar:
        return pd.read_parquet(cache)

    pbp = nfl.load_pbp([ano]).to_pandas()
    pbp = pbp[pbp["season_type"] == "REG"]
    if limpar:
        pbp = sem_garbage_time(pbp)
    pbp = pbp[(pbp["pass"] == 1) | (pbp["rush"] == 1)].dropna(subset=["epa"])

    passe = pbp[pbp["pass"] == 1]
    corrida = pbp[pbp["rush"] == 1]

    def media(d, coluna_time, nome):
        s = d.groupby(["game_id", coluna_time])["epa"].mean()
        s.index.names = ["game_id", "time"]
        return s.rename(nome)

    tab = pd.concat([
        media(passe, "posteam", "ataque_passe"),
        media(corrida, "posteam", "ataque_corrida"),
        media(passe, "defteam", "defesa_passe"),
        media(corrida, "defteam", "defesa_corrida"),
    ], axis=1).reset_index()

    semana = pbp.groupby("game_id")["week"].first()
    tab["semana"] = tab["game_id"].map(semana)
    tab["temporada"] = ano
    tab.to_parquet(cache)
    return tab


METRICAS = ["ataque_passe", "ataque_corrida", "defesa_passe", "defesa_corrida"]
MIN_JOGOS = 0  # sem mínimo: nas primeiras semanas a temporada anterior assume o lugar dos jogos que faltam
K_PRIOR = 6    # peso da temporada anterior, contado como "jogos": com 6 jogos jogados, vale metade


def mistura_com_anterior(atual, n, anterior, k=K_PRIOR):
    """Média da temporada até agora misturada com a média da temporada anterior.

    Com n jogos disputados: (n * atual + k * anterior) / (n + k). Sem jogos, vale a temporada
    anterior; com muitos jogos, vale quase só a atual. Sem temporada anterior, fica só a atual.
    """
    atual = np.asarray(atual, dtype=float)
    anterior = np.asarray(anterior, dtype=float)
    n = np.asarray(n, dtype=float)
    misto = (n * np.nan_to_num(atual) + k * anterior) / (n + k)
    return np.where(np.isnan(anterior), atual, misto)


def medias_acumuladas(stats: pd.DataFrame, k_prior: float = K_PRIOR) -> pd.DataFrame:
    """Média de cada métrica usando SÓ os jogos anteriores do time, misturada com o ano anterior.

    O shift(1) é o que evita vazamento: a média de um jogo nunca inclui o próprio jogo.
    A média da temporada anterior (inteira, já fechada) entra como ponto de partida.
    """
    s = stats.sort_values(["time", "temporada", "semana"]).copy()
    g = s.groupby(["time", "temporada"])
    anterior = s.groupby(["time", "temporada"])[METRICAS].mean()
    s["jogos_anteriores"] = g.cumcount()
    chaves = list(zip(s["time"], s["temporada"] - 1))
    for m in METRICAS:
        atual = g[m].transform(lambda x: x.expanding().mean().shift(1))
        prev = pd.Series([anterior[m].get(c, float("nan")) for c in chaves], index=s.index)
        s[m] = mistura_com_anterior(atual, s["jogos_anteriores"], prev, k_prior)
    return s[["game_id", "time", "jogos_anteriores"] + METRICAS]


def ajustar_pelo_adversario(stats: pd.DataFrame, calendario: pd.DataFrame) -> pd.DataFrame:
    """Desconta, do EPA de cada time em cada jogo, o quanto o adversário costuma ceder ou render.

    Um ataque que faz +0,20 contra uma defesa que cede +0,10 acima da média da liga fez, na verdade, +0,10.
    Só usa o que o adversário tinha mostrado ANTES do jogo (as mesmas médias pré-jogo do modelo) e a média da
    liga naquela mesma semana, então não vaza informação do futuro. Sem histórico do adversário, não ajusta.

    `calendario` precisa de game_id, home_team e away_team.
    """
    s = stats.copy()
    casa = s["game_id"].map(calendario.set_index("game_id")["home_team"])
    fora = s["game_id"].map(calendario.set_index("game_id")["away_team"])
    s["adversario"] = np.where(s["time"] == casa, fora, casa)

    pre = medias_acumuladas(s).merge(s[["game_id", "time", "temporada", "semana"]], on=["game_id", "time"])
    liga = pre.groupby(["temporada", "semana"])[METRICAS].transform("mean")
    pre[METRICAS] = pre[METRICAS] - liga  # quanto cada time foge da média da liga ANTES de jogar
    contra = pre[["game_id", "time"] + METRICAS].rename(columns={"time": "adversario"})
    s = s.merge(contra, on=["game_id", "adversario"], how="left", suffixes=("", "_adv"))

    # ataque de passe/corrida contra a defesa do adversário; defesa contra o ataque dele
    cruzado = {"ataque_passe": "defesa_passe", "ataque_corrida": "defesa_corrida",
               "defesa_passe": "ataque_passe", "defesa_corrida": "ataque_corrida"}
    for metrica, do_adversario in cruzado.items():
        s[metrica] = s[metrica] - s[do_adversario + "_adv"].fillna(0.0)
    return s.drop(columns=["adversario"] + [m + "_adv" for m in METRICAS])


def tabela_jogos(anos, limpar: bool = False, ajustar: bool = False) -> pd.DataFrame:
    """Uma linha por jogo: médias pré-jogo de casa e fora + resultado (margem e vitória).

    ajustar=True desconta a qualidade dos adversários do EPA de cada jogo (ajustar_pelo_adversario).
    """
    anos = list(anos)
    # O ano anterior ao primeiro só serve de ponto de partida; os jogos dele não entram na tabela.
    stats = pd.concat([stats_por_time_jogo(a, limpar=limpar) for a in [min(anos) - 1] + anos], ignore_index=True)
    if ajustar:
        calendario = nfl.load_schedules([min(anos) - 1] + anos).to_pandas()[["game_id", "home_team", "away_team"]]
        stats = ajustar_pelo_adversario(stats, calendario)
    feats = medias_acumuladas(stats)

    jogos = nfl.load_schedules(list(anos)).to_pandas()
    jogos = jogos[(jogos["game_type"] == "REG") & jogos["home_score"].notna()]
    jogos = jogos[["game_id", "season", "week", "home_team", "away_team",
                   "home_score", "away_score"]]

    casa = feats.add_prefix("casa_").rename(columns={"casa_game_id": "game_id", "casa_time": "home_team"})
    fora = feats.add_prefix("fora_").rename(columns={"fora_game_id": "game_id", "fora_time": "away_team"})
    t = jogos.merge(casa, on=["game_id", "home_team"]).merge(fora, on=["game_id", "away_team"])

    # Lesões: boletim da semana do jogo (QB titular fora e desfalques de ataque e defesa).
    les = features_lesoes(anos)
    les["temporada"] = les["temporada"].astype(int)
    les["semana"] = les["semana"].astype(int)
    for prefixo, coluna_time in (("casa_", "home_team"), ("fora_", "away_team")):
        l = les.rename(columns={"temporada": "season", "semana": "week", "time": coluna_time,
                                "qb_fora": prefixo + "qb_fora", "les_ataque": prefixo + "les_ataque",
                                "les_defesa": prefixo + "les_defesa"})
        t = t.merge(l, on=["season", "week", coluna_time], how="left")
    colunas_les = [p + c for p in ("casa_", "fora_") for c in ("qb_fora", "les_ataque", "les_defesa")]
    t[colunas_les] = t[colunas_les].fillna(0.0)

    colunas_medias = [p + m for p in ("casa_", "fora_") for m in METRICAS]
    t = t.dropna(subset=colunas_medias)
    t = t[(t["casa_jogos_anteriores"] >= MIN_JOGOS) & (t["fora_jogos_anteriores"] >= MIN_JOGOS)]
    t["margem"] = t["home_score"] - t["away_score"]
    t["venceu_casa"] = (t["margem"] > 0).astype(int)
    return t.reset_index(drop=True)
