import { corTexto } from './escala'
import { corDoTime, nomeDoTime } from './times'
import './Placar.css'

function Lado({ papel, time, outro, times, onMudar }) {
  const cor = corDoTime(time)
  return (
    <div
      className={`placar-lado placar-lado-${papel}`}
      style={{ background: cor, color: corTexto(cor) }}
    >
      <label className="placar-escolha">
        <span className="placar-funcao">{papel === 'casa' ? 'Joga em casa' : 'Joga fora'}</span>
        <select
          className="placar-select"
          value={time}
          onChange={(e) => onMudar(e.target.value)}
          aria-label={papel === 'casa' ? 'Time da casa' : 'Time visitante'}
        >
          {times
            .filter((t) => t !== outro)
            .map((t) => (
              <option key={t} value={t}>
                {nomeDoTime(t)}
              </option>
            ))}
        </select>
      </label>
      <div className="placar-sigla">{time}</div>
    </div>
  )
}

export default function Placar({ dados, casa, fora, onCasa, onFora }) {
  const p = dados.previsoes[`${casa}_${fora}`]
  if (!p) {
    return <p className="aviso-erro">Não há previsão para {casa} contra {fora}. Gere o arquivo de novo no notebook 04.</p>
  }

  const pCasa = Math.round(p.prob_casa * 100)
  const pFora = 100 - pCasa
  const favorito = p.prob_casa >= 0.5 ? casa : fora
  const pontos = Math.abs(p.margem).toFixed(1).replace('.', ',')

  return (
    <section className="placar" aria-label="Previsão do jogo">
      <div className="placar-lados">
        <Lado papel="casa" time={casa} outro={fora} times={dados.times} onMudar={onCasa} />
        <Lado papel="fora" time={fora} outro={casa} times={dados.times} onMudar={onFora} />
      </div>

      <div className="placar-prob">
        <div className="placar-numeros">
          <span className="placar-numero num">{pCasa}%</span>
          <span className="placar-rotulo">chance de vitória</span>
          <span className="placar-numero num">{pFora}%</span>
        </div>
        <div
          className="placar-barra"
          role="img"
          aria-label={`${nomeDoTime(casa)} ${pCasa}%, ${nomeDoTime(fora)} ${pFora}%`}
        >
          <span style={{ width: `${pCasa}%`, background: corDoTime(casa) }}></span>
          <span style={{ flex: 1, background: corDoTime(fora) }}></span>
        </div>
        <p className="placar-veredito">
          O modelo dá vantagem ao <strong>{nomeDoTime(favorito)}</strong>, por cerca de {pontos} pontos.
        </p>
      </div>
    </section>
  )
}
