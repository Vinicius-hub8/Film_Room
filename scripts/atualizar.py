"""Atualiza todos os arquivos de dados que o app lê (pasta web/public).

Uso:
    python scripts/atualizar.py                 # temporada atual, grava em web/public
    python scripts/atualizar.py --ano 2026
    python scripts/atualizar.py --forcar-rotas  # refaz também o arquivo de rotas
    python scripts/atualizar.py --rapido        # só os jogos e placares (semanas.json); nada fora da temporada

Roda sozinho todo dia pelo GitHub Actions (veja .github/workflows/atualizar.yml).
"""
import argparse
import datetime
import json
import sys
import time
import traceback
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "src"))

from film_room.avaliacao import gerar_avaliacao  # noqa: E402
from film_room.calendario import em_temporada, montar_status, temporada_atual  # noqa: E402
from film_room.data import carregar_temporada  # noqa: E402
from film_room.exportar import gerar_perfis, gerar_previsoes  # noqa: E402
from film_room.historico import gerar_historico  # noqa: E402
from film_room.rotas import gerar_rotas  # noqa: E402
from film_room.semanas import gerar_semanas  # noqa: E402
from film_room.visuais import salvar_json, zonas_do_time  # noqa: E402


def passo(nome, funcao, erros):
    inicio = time.time()
    try:
        funcao()
        print(f"ok   {nome} ({time.time() - inicio:.0f}s)", flush=True)
    except Exception:
        erros.append(nome)
        print(f"ERRO {nome}", flush=True)
        traceback.print_exc()


def terminar(destino, ano, modo, erros):
    """Grava o status (sempre, mesmo com falhas, para o site mostrar a verdade) e encerra com o código certo."""
    status = montar_status(datetime.datetime.now(datetime.timezone.utc), ano, modo, erros)
    (destino / "ultima-atualizacao.json").write_text(json.dumps(status, ensure_ascii=False), encoding="utf-8")
    if erros:
        print("Falharam: " + ", ".join(erros))
        sys.exit(1)
    print("Tudo atualizado.")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ano", type=int, default=temporada_atual())
    ap.add_argument("--destino", default=str(RAIZ / "web" / "public"))
    ap.add_argument("--forcar-rotas", action="store_true")
    ap.add_argument("--forcar-historico", action="store_true", help="refaz também os arquivos das temporadas passadas")
    ap.add_argument("--rapido", action="store_true", help="só semanas.json (jogos e placares); não faz nada fora da temporada")
    args = ap.parse_args()

    if args.rapido and not em_temporada():
        print("Fora da temporada: a atualização rápida não tem o que fazer.")
        return

    ano = args.ano
    destino = Path(args.destino)
    destino.mkdir(parents=True, exist_ok=True)
    treino = range(2016, ano + 1)
    erros = []
    print(f"Temporada {ano}, gravando em {destino}", flush=True)

    passo("semanas.json", lambda: gerar_semanas(treino, ano, str(destino / "semanas.json")), erros)
    if args.rapido:
        return terminar(destino, ano, "rapido", erros)
    passo("historico e desempenho", lambda: gerar_historico(ano, str(destino), forcar=args.forcar_historico), erros)
    passo("avaliacao.json", lambda: gerar_avaliacao(ano, str(destino / "avaliacao.json")), erros)
    passo("previsoes.json", lambda: gerar_previsoes(treino, ano, str(destino / "previsoes.json")), erros)
    passo("perfis.json", lambda: gerar_perfis(ano, str(destino / "perfis.json")), erros)

    def zonas():
        df = carregar_temporada(ano)  # gerar_perfis acabou de atualizar o cache desta temporada
        times = sorted(df["posteam"].dropna().unique())
        for t in times:
            salvar_json(zonas_do_time(df, t), str(destino / f"zonas_{t}.json"))
        salvar_json(list(times), str(destino / "times.json"))

    passo("zonas e times", zonas, erros)

    def rotas():
        arquivo = destino / "rotas.json"
        for ano_rotas in (ano, ano - 1):  # os dados de rota saem com atraso: usa o ano mais recente que existir
            if arquivo.exists() and not args.forcar_rotas:
                if json.loads(arquivo.read_text(encoding="utf-8")).get("temporada") == ano_rotas:
                    print(f"     rotas.json já está em {ano_rotas}, mantido")
                    return
            try:
                gerar_rotas(ano_rotas, str(arquivo))
                print(f"     rotas de {ano_rotas}")
                return
            except Exception as e:
                print(f"     rotas de {ano_rotas} indisponíveis: {e}")
        raise RuntimeError("sem dados de rota para os dois últimos anos")

    passo("rotas.json", rotas, erros)

    terminar(destino, ano, "completo", erros)


if __name__ == "__main__":
    main()
