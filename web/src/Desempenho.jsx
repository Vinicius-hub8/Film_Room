import useJson from './useJson'
import './Desempenho.css'

function pct(n, casas = 1) {
  return n === null || n === undefined ? '-' : (n * 100).toFixed(casas).replace('.', ',') + '%'
}

function dec(n) {
  return n === null || n === undefined ? '-' : n.toFixed(3).replace('.', ',')
}

// Diferença com sinal, no estilo brasileiro: +0,0010 ou −0,0250
function dec2(n) {
  return n.toFixed(2).replace('.', ',')
}

function sinal(n) {
  return (n >= 0 ? '+' : '−') + Math.abs(n).toFixed(4).replace('.', ',')
}

const VEREDITO = {
  melhor: 'Melhor que a linha',
  pior: 'Pior que a linha',
  igual: 'Igual à linha (dentro da margem de erro)',
}

function TabelaModelos({ bloco }) {
  return (
    <div className="tabela-rolagem">
      <table className="desempenho-tabela">
        <thead>
          <tr>
            <th scope="col">Modelo</th>
            <th scope="col">Acerto</th>
            <th scope="col">Erro (log-loss)</th>
            <th scope="col">Brier</th>
            <th scope="col">Erro comparado à linha</th>
          </tr>
        </thead>
        <tbody>
          {bloco.modelos.map((m) => (
            <tr key={m.id}>
              <th scope="row">{m.nome}</th>
              <td className="num">{pct(m.acerto)}</td>
              <td className="num">{dec(m.logloss)}</td>
              <td className="num">{dec(m.brier)}</td>
              <td>
                {m.referencia ? (
                  <span className="veredito veredito-igual">Referência</span>
                ) : (
                  <>
                    <span className="num">{sinal(m.dif_logloss.valor)} </span>
                    <span className={'veredito veredito-' + m.veredito}>{VEREDITO[m.veredito]}</span>
                    <span className="desempenho-ic num">
                      margem de erro de 95%: {sinal(m.dif_logloss.baixo)} a {sinal(m.dif_logloss.alto)}
                    </span>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function resumoDaLinha(bloco) {
  const completo = bloco.modelos.find((m) => m.id === 'completo')
  const semLinha = bloco.modelos.find((m) => m.id === 'sem_linha')
  const casa = bloco.modelos.find((m) => m.id === 'casa')
  if (!completo || !semLinha || !casa) return null
  const efeito = {
    igual: 'não mudam a previsão de um jeito que se distinga da sorte',
    melhor: 'melhoram a previsão',
    pior: 'pioram a previsão',
  }[completo.veredito]
  return (
    <>
      Elo, forma recente e descanso {efeito} em relação a usar só a linha de aposta: a diferença no erro é de{' '}
      {sinal(completo.dif_logloss.valor)}, com margem de erro de {sinal(completo.dif_logloss.baixo)} a{' '}
      {sinal(completo.dif_logloss.alto)}.{' '}
      {completo.veredito === 'igual' &&
        'Na prática, o modelo completo é a própria linha de aposta em outro formato. '}
      Sem a linha, esse conjunto sozinho acerta {pct(semLinha.acerto)}, contra {pct(casa.acerto)} de quem chuta sempre a
      casa: é o que o trabalho com os dados do time consegue por conta própria.
    </>
  )
}

function resumoDoEpa(bloco) {
  const comLinha = bloco.modelos.filter((m) => !m.referencia && m.id.startsWith('linha_'))
  const melhores = comLinha.filter((m) => m.veredito === 'melhor')
  const piores = comLinha.filter((m) => m.veredito === 'pior')
  const sozinho = bloco.modelos.find((m) => m.id === 'epa_lesoes')
  const ref = bloco.modelos.find((m) => m.referencia)
  const nomes = (lista) => lista.map((m) => `“${m.nome}”`).join(' e ')
  return (
    <>
      {melhores.length > 0
        ? `Combinar a linha com o EPA ou as lesões melhorou a previsão em ${nomes(melhores)}. `
        : 'Nenhuma combinação com EPA ou lesões ficou melhor que a linha sozinha. '}
      {piores.length > 0 &&
        `Em ${nomes(piores)} o erro até aumentou, com margem de erro que exclui o zero: o modelo passou a aprender ruído. `}
      {sozinho &&
        ref &&
        `Sem a linha, a segunda leitura acerta ${pct(sozinho.acerto)}, contra ${pct(ref.acerto)} da linha de aposta. `}
      O EPA e as lesões continuam úteis para explicar um jogo, mas a linha de aposta já tem essa informação.
    </>
  )
}

export function GraficoCalibracao({ faixas }) {
  const x = (p) => 50 + ((p - 0.5) / 0.5) * 290
  const y = (p) => 300 - ((p - 0.5) / 0.5) * 280
  const marcas = [0.5, 0.6, 0.7, 0.8, 0.9, 1]
  return (
    <svg
      viewBox="0 0 360 350"
      className="grafico-calibracao"
      role="img"
      aria-label="Gráfico de calibração: quanto mais perto da linha diagonal, mais honesta a porcentagem do modelo. A tabela abaixo traz os mesmos números."
    >
      {marcas.map((m) => (
        <g key={m}>
          <line x1="50" x2="340" y1={y(m)} y2={y(m)} className="grafico-grade" />
          <text x="44" y={y(m) + 4} textAnchor="end" className="grafico-texto">
            {Math.round(m * 100)}%
          </text>
          <text x={x(m)} y="318" textAnchor="middle" className="grafico-texto">
            {Math.round(m * 100)}%
          </text>
        </g>
      ))}
      <line x1={x(0.5)} y1={y(0.5)} x2={x(1)} y2={y(1)} className="grafico-diagonal" />
      {faixas.map((f) => (
        <circle key={f.de} cx={x(f.previsto)} cy={y(f.real)} r={3 + Math.sqrt(f.jogos) / 4} className="grafico-ponto">
          <title>
            {`O modelo dizia ${pct(f.previsto, 0)} e o favorito ganhou ${pct(f.real, 0)} (${f.jogos} jogos)`}
          </title>
        </circle>
      ))}
      <text x="195" y="342" textAnchor="middle" className="grafico-texto">
        O que o modelo dizia (confiança no favorito)
      </text>
      <text x="12" y="160" textAnchor="middle" transform="rotate(-90 12 160)" className="grafico-texto">
        Quanto o favorito ganhou
      </text>
    </svg>
  )
}

export function SecaoModelos({ avaliacao }) {
  const a = avaliacao.modelos_linha
  const b = avaliacao.modelos_epa
  return (
    <>
      <section className="analise-secao">
        <h2>O que cada parte do modelo acrescenta?</h2>
        <p className="analise-intro">
          Os mesmos {a.jogos.toLocaleString('pt-BR')} jogos da temporada regular de {a.de} a {a.ate}, previstos por
          cinco modelos, cada um treinado só com as temporadas anteriores. A última coluna compara o erro de cada um com
          o de usar só a linha de aposta. O log-loss pune probabilidades confiantes e erradas, e o Brier é o erro
          quadrático médio das probabilidades: nos dois, menor é melhor. A margem de erro de 95% diz até onde a
          diferença pode ser sorte: se ela inclui o zero, não dá para afirmar que um modelo é melhor que o outro.
        </p>
        <TabelaModelos bloco={a} />
        <p className="desempenho-honesto">{resumoDaLinha(a)}</p>
      </section>

      <section className="analise-secao">
        <h2>O EPA dos confrontos e as lesões ajudam?</h2>
        <p className="analise-intro">
          A segunda leitura de cada jogo usa o EPA de cada ataque e defesa e o boletim de lesões. Para saber se isso
          traz algo que a linha de aposta ainda não sabe, os modelos abaixo foram testados nos mesmos {b.jogos.toLocaleString('pt-BR')}{' '}
          jogos de {b.de} a {b.ate}, com o mesmo treino.
        </p>
        <TabelaModelos bloco={b} />
        <p className="desempenho-honesto">{resumoDoEpa(b)}</p>
      </section>
    </>
  )
}

export function SecaoPerfis({ perfis }) {
  const sem = perfis.estabilidade.sem_filtro
  const com = perfis.estabilidade.com_filtro_garbage_time
  const p = perfis.persistencia
  const taxa = (x) => (x.mantem === null ? '-' : pct(x.mantem, 0))
  return (
    <section className="analise-secao">
      <h2>Quanto confiar nas forças e fraquezas?</h2>
      <p className="analise-intro">
        Para medir o que é sinal e o que é sorte, cada temporada de {perfis.temporadas[0]} a{' '}
        {perfis.temporadas[perfis.temporadas.length - 1]} foi cortada em duas: as semanas pares e as ímpares. Se o
        ranking de uma situação reflete a qualidade do time, ele deveria se repetir nas duas metades.
      </p>
      <p>
        A correlação entre as metades foi de {dec2(sem.epa_ajustado)} (1 seria um ranking idêntico, 0 seria
        pura sorte): o ranking por situação se repete só em parte. Por isso o app mostra um nível de confiança e só chama
        de força ou fraqueza o que passa de {Math.round(perfis.confianca_minima * 100)}%.
      </p>
      <p className="desempenho-honesto">
        Dos times que o ranking põe entre os 8 melhores, {taxa(p.forca_so_ranking)} continuam na metade de cima na outra
        parte da temporada; com a regra de confiança do app, {taxa(p.forca_com_confianca)}. Nas fraquezas, de{' '}
        {taxa(p.fraqueza_so_ranking)} para {taxa(p.fraqueza_com_confianca)}. O acaso daria 50%. Também testei tirar o garbage
        time (jogadas de jogo já decidido): não melhorou, e o ranking ficou até um pouco menos estável ({dec2(com.epa_ajustado)}{' '}
        contra {dec2(sem.epa_ajustado)}), então o filtro não é usado.
      </p>
    </section>
  )
}

export default function Desempenho({ dados, onVerTemporada }) {
  const total = dados.total
  const avaliacao = useJson('/avaliacao.json').dados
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

      {avaliacao && <SecaoModelos avaliacao={avaliacao} />}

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
        <GraficoCalibracao faixas={dados.calibracao} />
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

      {avaliacao && <SecaoPerfis perfis={avaliacao.perfis} />}
    </div>
  )
}
