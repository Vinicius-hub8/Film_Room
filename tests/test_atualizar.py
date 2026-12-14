import importlib.util
import json
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parents[1]


def carregar_script():
    spec = importlib.util.spec_from_file_location("atualizar", RAIZ / "scripts" / "atualizar.py")
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    return modulo


def test_sem_falhas_grava_o_status_e_termina_normalmente(tmp_path):
    carregar_script().terminar(tmp_path, 2026, "completo", [])
    status = json.loads((tmp_path / "ultima-atualizacao.json").read_text(encoding="utf-8"))
    assert status["modo"] == "completo" and status["temporada"] == 2026 and status["falhas"] == []
    assert status["atualizado_em"].endswith("Z")


def test_com_falhas_grava_o_status_mesmo_assim_e_termina_com_erro(tmp_path):
    with pytest.raises(SystemExit) as saida:
        carregar_script().terminar(tmp_path, 2026, "rapido", ["rotas.json"])
    assert saida.value.code == 1  # o workflow fica vermelho, mas o que deu certo ainda é salvo e publicado
    status = json.loads((tmp_path / "ultima-atualizacao.json").read_text(encoding="utf-8"))
    assert status["falhas"] == ["rotas.json"] and status["modo"] == "rapido"
