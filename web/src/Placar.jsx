import { corTexto } from './escala'
import { corDoTime, nomeDoTime } from './times'
import './Placar.css'

function Lado({ papel, time, outro, times, onMudar, editavel, neutro }) {
  const cor = corDoTime(time)
  const rotulo = neutro
    ? papel === 'casa'
      ? 'Mandante designado'
      : 'Visitante designado'
    : papel === 'casa'
      ? 'Joga em casa'
      : 'Joga fora'
  return (
    <div
      className={`placar-lado placar-lado-${papel}`}
      style={{ background: cor, color: corTexto(cor) }}
    >
      {editavel ? (
        <label className="placar-escolha">
          <span className="placar-funcao">{rotulo}</span>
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
      ) : (
        <div className="placar-fixo">
          <span className="placar-funcao">{rotulo}</span>
          <h2 className="placar-nome">{nomeDoTime(time)}</h2>
        </div>
      )}
      <div className="placar-sigla">{time}</div>
    </div>
  )
}

export default function Placar({
  previsao,
  casa,
  fora,
  times = [],
  onCasa,
  onFora,
  editavel = true,
  placar = null,
  motivoSem = null,
  neutro = false,
}) {
  const campoNeutro = neutro || Boolean(previsao && previsao.neutro)
  const lados = (
    <div className="placar-lados">
      <Lado papel="casa" time={casa} outro={fora} times={times} onMudar={onCasa} editavel={editavel} neutro={campoNeutro} />
      <Lado papel="fora" time={fora} outro={casa} times={times} onMudar={onFora} editavel={editavel} neutro={campoNeutro} />
    </div>
  )

  if (!previsao) {
    return (
      <section className="placar" aria-label="Jogo">
        {lados}
        <div className="placar-prob">
          {placar && <Resultado casa={casa} fora={fora} placar={placar} />}
          <p className="placar-veredito">{motivoSem || 'Não há previsão para este confronto.'}</p>
        </div>
      </section>
    )
  }

  const pCasa = Math.round(previsao.prob_casa * 100)
  const pFora = 100 - pCasa
  const favorito = previsao.prob_casa >= 0.5 ? casa : fora
  const pontos = Math.abs(previsao.margem).toFixed(1).replace('.', ',')

  // Abaixo de 55% o modelo não separa os times com segurança: chama de jogo equilibrado.
  const equilibrado = Math.abs(previsao.prob_casa - 0.5) < 0.05
  const pFavorito = Math.max(pCasa, pFora)

  let desfecho = null
  if (placar && placar.casa !== placar.fora) {
    const venceu = placar.casa > placar.fora ? casa : fora
    if (equilibrado) desfecho = `Como o jogo era equilibrado, o ${nomeDoTime(venceu)} vencer não contradiz o modelo.`
    else if (venceu === favorito) desfecho = `O favorito do modelo venceu: o ${nomeDoTime(venceu)}.`
    else desfecho = `O modelo errou: o ${nomeDoTime(venceu)} venceu mesmo sendo o menos cotado.`
  }

  return (
    <section className="placar" aria-label="Previsão do jogo">
      {lados}

      <div className="placar-prob">
        {placar && <Resultado casa={casa} fora={fora} placar={placar} />}
        <div className="placar-numeros">
          <span className="placar-numero num">{pCasa}%</span>
          <span className="placar-rotulo">chance de vitória antes do jogo</span>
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
          {equilibrado ? (
            <>
              Jogo equilibrado: o modelo {placar ? 'via' : 'vê'} uma vantagem pequena do{' '}
              <strong>{nomeDoTime(favorito)}</strong> ({pFavorito}%), pouco para separar os dois times com segurança.
            </>
          ) : (
            <>
              O modelo {placar ? 'dava' : 'dá'} vantagem ao <strong>{nomeDoTime(favorito)}</strong>, por cerca de{' '}
              {pontos} pontos.
            </>
          )}
          {desfecho ? ` ${desfecho}` : ''}
        </p>
        {campoNeutro && (
          <p className="placar-nota">Campo neutro: nenhum dos dois times tem a vantagem de jogar em casa.</p>
        )}
      </div>
    </section>
  )
}

function Resultado({ casa, fora, placar }) {
  return (
    <div className="placar-resultado">
      <span className="placar-rotulo">Resultado final</span>
      <p className="placar-final num">
        {casa} {placar.casa} x {placar.fora} {fora}
      </p>
    </div>
  )
}
