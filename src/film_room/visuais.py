import json

import pandas as pd
import matplotlib.pyplot as plt

BINS = [-100, -1, 9, 19, 100]
FAIXAS = ['atrás da linha', 'curto (0-9)', 'médio (10-19)', 'longo (20+)']
LADOS = ['left', 'middle', 'right']

def alvos_do_jogador(df, jogador, motion=None):
    """Passes em que o jogador foi o alvo. motion=True/False filtra; None = todos."""
    alvos = df[(df['pass'] == 1) & (df['receiver_player_name'] == jogador)].copy()
    if motion is not None:
        alvos = alvos[alvos['is_motion'] == motion]
    alvos['faixa'] = pd.cut(alvos['air_yards'], bins=BINS, labels=FAIXAS)
    return alvos

def matrizes_zona(alvos):
    """EPA médio e nº de alvos por zona, na ordem de desenho (longo em cima)."""
    epa = alvos.pivot_table(index='faixa', columns='pass_location', values='epa', aggfunc='mean', observed=False)
    n = pd.crosstab(alvos['faixa'], alvos['pass_location'])
    ordem = FAIXAS[::-1]
    return (epa.reindex(index=ordem ,  columns=LADOS), n.reindex(index=ordem, columns=LADOS))

def mapa_calor(df, jogador, motion=None, titulo=None):
    alvos = alvos_do_jogador(df, jogador, motion)
    if alvos.empty:
        raise ValueError(f'Nenhum alvo encontrado para {jogador}. Confira o nome (ex.: J.Smith-Njigba).')
    epa, n = matrizes_zona(alvos)

    fig, ax = plt.subplots(figsize=(6, 6))
    im = ax.imshow(epa.values, cmap='RdYlGn', vmin=-1, vmax=1)
    ax.set_xticks(range(3)); ax.set_xticklabels(['esquerda', 'meio', 'direita'])
    ax.set_yticks(range(4)); ax.set_yticklabels(epa.index)
    for i in range(4):
        for j in range(3):
            v, q = epa.values[i, j], n.values[i, j]
            ax.text(j, i, '-' if pd.isna(v) else f'{v:.2f}\n({int(q)})', ha='center', va='center')
    fig.colorbar(im, label='EPA médio')
    ax.set_title(titulo or f'{jogador}: EPA por zona (nº de alvos)')
    plt.close(fig)
    return fig

def _resumo(g):
    """Resumo de um grupo de passes: alvos, EPA médio e % de completos."""
    if len(g) == 0:
        return {'alvos' : 0, 'epa': None, 'completos': None}
    return {'alvos': int(len(g)),'epa': round(float(g['epa'].mean()), 3), 'completos': round(float(g['complete_pass'].mean()), 3)}
def zonas_do_time(df, time):
    passes = df[(df['pass'] == 1) & (df['posteam'] == time)].copy()
    passes['faixa'] = pd.cut(passes['air_yards'], bins=BINS, labels=FAIXAS)
    zonas = []
    for faixa in FAIXAS:
        for lado in LADOS:
            g = passes[(passes['faixa'] == faixa) & (passes['pass_location'] == lado)]
            top = g['receiver_player_name'].value_counts().head(3)
            zonas.append({
                'faixa': faixa,
                'lado': lado,
                **_resumo(g),
                'top_receptores': [{'nome': n, 'alvos': int(q)} for n, q in top.items()],
                'com_motion': _resumo(g[g['is_motion'] == True]),
                'sem_motion': _resumo(g[g['is_motion'] != True]),
            })
    return {'time': time, 'zonas': zonas}

def salvar_json(dados, caminho):
    with open(caminho, 'w', encoding='utf-8') as f:
        json.dump(dados, f, ensure_ascii=False, indent=2)
