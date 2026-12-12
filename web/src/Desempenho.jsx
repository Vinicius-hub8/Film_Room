import './Desempenho.css'

function pct(n, casas = 1) {
  return n === null || n === undefined ? '-' : (n * 100).toFixed(casas).replace('.', ',') + '%'
}

function dec(n) {
  return n === null || n === undefined ? '-' : n.toFixed(3).replace('.', ',')
}

export default function Desempenho({ dados, onVerTemporada }) {
  const total = dados.total
  const passadas = dados.temporadas.filter((t) => !t.parcial)
  const melhor = passadas.reduce((a, b) => (b.acerto_modelo > a.acerto_modelo ? b : a))
  const pior = passadas.reduce((a, b) => (b.acerto_modelo < a.acerto_modelo ? b : a))

  return (
    <div className="conteudo">
      <section>
        <h2 className="desempenho-titulo">O modelo funciona? O teste em temporadas passadas</h2>
        <p className="analise-intro">
          Cada jogo de {total.de} a {total.ate} foi previsto como se fosse na véspera: o modelo de cada temporada é
          treinado só com as temporadas anteriores e usa apenas informações que existiam antes do jogo. O resultado real
          entra depois, só para conferir. Nenhum jogo foi escolhido a dedo.
        </p>

        <div className="destaques">
          <div>
            <p className="destaque-num num">{pct(total.acerto_modelo)}</p>
            <p>de acerto do modelo em {total.jogos.toLocaleString('pt-BR')} jogos</p>
          </div>
          <div>
            <p className="destaque-num destaque-num-suave num">{pct(total.acerto_casa)}</p>
            <p>se chutasse sempre o time da casa</p>
          </div>
          <div>
            <p className="destaque-num destaque-num-suave num">{pct(total.acerto_mercado)}</p>
            <p>escolhendo sempre o favorito da linha de aposta</p>
          </div>
        </div>

        <p className="desempenho-honesto">
          O modelo ganha com folga de quem chuta, mas anda praticamente junto com as casas de aposta: não as supera. O
          erro das probabilidades (log-loss, quanto menor melhor) também é igual: {dec(total.logloss_modelo)} do modelo
          contra {dec(total.logloss_mercado)} das odds. O valor do app está em mostrar de onde vem cada probabilidade e
          em dizer com honestidade o quanto ela vale.
        </p>
      </section>

      <section className="analise-secao">
        <h2>Acerto por temporada</h2>
        <p className="analise-intro">
          Uma temporada tem cerca de 270 jogos, e o acerto oscila uns 3 pontos para cima ou para baixo só por sorte. Aqui
          vão todas, as boas e as ruins: a melhor foi {melhor.temporada} ({pct(melhor.acerto_modelo)}) e a pior,{' '}
          {pior.temporada} ({pct(pior.acerto_modelo)}).
        </p>
        <table className="desempenho-tabela">
          <thead>
            <tr>
              <th scope="col">Temporada</th>
              <th scope="col">Jogos</th>
              <th scope="col">Modelo</th>
              <th scope="col">Sempre a casa</th>
              <th scope="col">Favorito da linha</th>
              <th scope="col"></th>
            </tr>
          </thead>
          <tbody>
            {[...dados.temporadas].reverse().map((t) => (
              <tr key={t.temporada}>
                <th scope="row">
                  {t.temporada}
                  {t.parcial ? ' (até agora)' : ''}
                </th>
                <td className="num">{t.jogos}</td>
                <td className="num">
                  <strong>{pct(t.acerto_modelo)}</strong>
                  <span className="desempenho-barra" aria-hidden="true">
                    <span style={{ width: `${t.acerto_modelo * 100}%` }}></span>
                  </span>
                </td>
                <td className="num">{pct(t.acerto_casa)}</td>
                <td className="num">{pct(t.acerto_mercado)}</td>
                <td>
                  <button type="button" className="link-botao" onClick={() => onVerTemporada(t.temporada)}>
                    Ver jogos
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {dados.playoffs && (
        <section className="analise-secao">
          <h2>E nos playoffs?</h2>
          <p className="analise-intro">
            Nos playoffs de {dados.playoffs.de} a {dados.playoffs.ate} ({dados.playoffs.jogos} jogos), o modelo acertou{' '}
            {pct(dados.playoffs.acerto_modelo)}, igual ao favorito da linha de aposta ({pct(dados.playoffs.acerto_mercado)}).
            O time da casa, que costuma ser o de melhor campanha, venceu {pct(dados.playoffs.acerto_casa)}, um pouco mais
            que o modelo: com tão poucos jogos, a diferença de um ou dois jogos é só ruído. O Super Bowl é em campo neutro,
            então ali o modelo não dá vantagem a ninguém por jogar em casa.
          </p>
          <table className="desempenho-tabela">
            <thead>
              <tr>
                <th scope="col">Fase</th>
                <th scope="col">Jogos</th>
                <th scope="col">Modelo</th>
                <th scope="col">Favorito da linha</th>
              </tr>
            </thead>
            <tbody>
              {dados.playoffs.por_fase.map((f) => (
                <tr key={f.tipo}>
                  <th scope="row">{f.nome}</th>
                  <td className="num">{f.jogos}</td>
                  <td className="num">
                    <strong>{pct(f.acerto_modelo)}</strong>
                  </td>
                  <td className="num">{pct(f.acerto_mercado)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="analise-nota">
            Os jogos de cada temporada, com os playoffs no fim, estão no seletor da aba de jogos.
          </p>
        </section>
      )}

      <section className="analise-secao">
        <h2>Quando o modelo diz 70%, acontece 70%?</h2>
        <p className="analise-intro">
          Acertar o vencedor não basta: a porcentagem também precisa fazer sentido. Aqui os jogos de {total.de} a{' '}
          {total.ate} foram separados pela confiança do modelo no favorito. Se as duas colunas são parecidas, a
          porcentagem é honesta.
        </p>
        <table className="desempenho-tabela">
          <thead>
            <tr>
              <th scope="col">Confiança no favorito</th>
              <th scope="col">Jogos</th>
              <th scope="col">O modelo dizia</th>
              <th scope="col">O favorito ganhou</th>
            </tr>
          </thead>
          <tbody>
            {dados.calibracao.map((c) => (
              <tr key={c.de}>
                <th scope="row">
                  {c.de}% a {c.ate}%
                </th>
                <td className="num">{c.jogos}</td>
                <td className="num">{pct(c.previsto, 0)}</td>
                <td className="num">
                  <strong>{pct(c.real, 0)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="analise-nota">
          Com poucos jogos por faixa, diferenças de 2 a 4 pontos são normais. Perto dos 70% a 75%, por exemplo, o
          favorito ganhou mais do que o previsto, e nas faixas baixas um pouco menos.
        </p>
      </section>
    </div>
  )
}
