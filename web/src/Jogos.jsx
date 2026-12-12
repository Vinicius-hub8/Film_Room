import { corDoTime, nomeDoTime } from './times'
import './Jogos.css'

const FASES = { WC: 'Wild Card', DIV: 'Rodada divisional', CON: 'Final da conferência', SB: 'Super Bowl' }

function rotuloDaSemana(jogos, semana) {
  const g = jogos.find((x) => x.semana === semana)
  return g && g.tipo && g.tipo !== 'REG' && FASES[g.tipo] ? FASES[g.tipo] : `Semana ${semana}`
}

function nomeDoDia(data) {
  const d = new Date(`${data}T12:00:00`)
  const texto = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

function Time({ sigla, lado }) {
  return (
    <span className={`jogo-time jogo-time-${lado}`}>
      <span className="jogo-cor" style={{ background: corDoTime(sigla) }}></span>
      <span>
        <strong className="jogo-sigla">{sigla}</strong>
        <span className="jogo-nome">{nomeDoTime(sigla)}</span>
      </span>
    </span>
  )
}

// true/false se o jogo já foi disputado e tinha previsão; null caso contrário
function acertouDe(jogo) {
  if (jogo.acertou !== undefined) return jogo.acertou
  return jogo.pos_jogo ? jogo.pos_jogo.previsao_acertou : null
}

function Linha({ jogo, onAbrir }) {
  const p = jogo.previsao
  const pCasa = p ? Math.round(p.prob_casa * 100) : null
  const acertou = acertouDe(jogo)

  return (
    <button type="button" className="jogo" onClick={() => onAbrir(jogo)}>
      <Time sigla={jogo.casa} lado="casa" />
      <span className="jogo-centro">
        {jogo.finalizado ? (
          <span className="jogo-placar num">
            {jogo.placar.casa} x {jogo.placar.fora}
          </span>
        ) : (
          <span className="jogo-hora num">{jogo.hora || 'a definir'}</span>
        )}
      </span>
      <Time sigla={jogo.fora} lado="fora" />
      <span className="jogo-previsao">
        {p ? (
          <>
            <span className="num">
              Chance de vitória: {jogo.casa} {pCasa}%, {jogo.fora} {100 - pCasa}%
              {Math.abs(p.prob_casa - 0.5) < 0.05 ? ' (jogo equilibrado)' : ''}
              {jogo.neutro ? ' (campo neutro)' : ''}
            </span>
            {acertou !== null && (
              <span className={'jogo-selo ' + (acertou ? 'jogo-selo-certa' : 'jogo-selo-errada')}>
                {acertou ? 'Previsão certa' : 'Previsão errada'}
              </span>
            )}
          </>
        ) : (
          <span>Sem previsão para este jogo</span>
        )}
      </span>
    </button>
  )
}

export default function Jogos({ dados, semana: semanaEscolhida, onSemana, onAbrir, temporadas = [], onTemporada }) {
  const semanas = [...new Set(dados.jogos.map((j) => j.semana))].sort((a, b) => a - b)
  // sem semana na URL (ou com uma que não existe) abre na semana atual
  const semana = semanas.includes(semanaEscolhida) ? semanaEscolhida : dados.semana_atual
  const jogos = dados.jogos.filter((j) => j.semana === semana)

  const porDia = []
  for (const j of jogos) {
    const ultimo = porDia[porDia.length - 1]
    if (ultimo && ultimo.data === j.data) ultimo.jogos.push(j)
    else porDia.push({ data: j.data, jogos: [j] })
  }

  const comPrevisao = jogos.filter((g) => acertouDe(g) !== null && acertouDe(g) !== undefined)
  const certas = comPrevisao.filter((g) => acertouDe(g)).length
  const indice = semanas.indexOf(semana)

  return (
    <section>
      {temporadas.length > 1 && (
        <label className="temporada-escolha">
          Temporada
          <select value={dados.temporada} onChange={(e) => onTemporada(Number(e.target.value))}>
            {temporadas.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      )}
      {dados.historico && (
        <p className="semana-intro">
          Temporada passada: cada previsão foi feita só com o que existia antes do jogo, e o resultado real aparece
          ao lado para conferir. Veja a aba Desempenho do modelo para o resumo.
        </p>
      )}
      <div className="semana-topo">
        <h2>{rotuloDaSemana(dados.jogos, semana)}</h2>
        <div className="semana-controles">
          <button type="button" disabled={indice <= 0} onClick={() => onSemana(semanas[indice - 1])}>
            Rodada anterior
          </button>
          <select value={semana} onChange={(e) => onSemana(Number(e.target.value))} aria-label="Escolher rodada">
            {semanas.map((s) => (
              <option key={s} value={s}>
                {rotuloDaSemana(dados.jogos, s)}
              </option>
            ))}
          </select>
          <button type="button" disabled={indice >= semanas.length - 1} onClick={() => onSemana(semanas[indice + 1])}>
            Próxima rodada
          </button>
        </div>
      </div>

      <p className="semana-intro">
        Clique em um jogo para ver a previsão, o porquê e, se ele já aconteceu, o que decidiu o resultado. Horários de Brasília.
        {comPrevisao.length > 0
          ? ` Nesta semana o modelo acertou ${certas} de ${comPrevisao.length} jogos já disputados.`
          : ''}
      </p>

      {porDia.map((dia) => (
        <div key={dia.data} className="dia">
          <h3>{nomeDoDia(dia.data)}</h3>
          <div className="dia-jogos">
            {dia.jogos.map((j) => (
              <Linha key={j.id} jogo={j} onAbrir={onAbrir} />
            ))}
          </div>
        </div>
      ))}
    </section>
  )
}
