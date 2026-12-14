"""Em que ponto do ano a NFL está e o que gravar no arquivo de status da atualização."""
import datetime


def temporada_atual(hoje: datetime.date = None) -> int:
    """A temporada de setembro a fevereiro pertence ao ano em que começou.

    Entre março e o começo de setembro (fora de temporada) continua valendo a última, que já
    terminou, porque a nova ainda não tem jogos nos dados.
    """
    hoje = hoje or datetime.date.today()
    if hoje.month > 9 or (hoje.month == 9 and hoje.day >= 12):
        return hoje.year
    return hoje.year - 1


def em_temporada(hoje: datetime.date = None) -> bool:
    """True de 1º de setembro até 20 de fevereiro (o Super Bowl é no máximo na metade de fevereiro).

    Serve para a atualização rápida, que roda várias vezes por dia e não tem o que fazer no resto do ano.
    """
    hoje = hoje or datetime.date.today()
    if hoje.month >= 9 or hoje.month == 1:
        return True
    return hoje.month == 2 and hoje.day <= 20


def montar_status(agora: datetime.datetime, ano: int, modo: str, falhas: list) -> dict:
    """Conteúdo do ultima-atualizacao.json: quando, de que tipo e o que falhou.

    O site mostra a data ao usuário e avisa quando ela fica velha demais, e a mudança diária do arquivo também
    conta como atividade no repositório: o GitHub desativa workflows agendados após 60 dias sem atividade.
    """
    return {
        "atualizado_em": agora.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "temporada": ano,
        "modo": modo,
        "falhas": list(falhas),
    }
