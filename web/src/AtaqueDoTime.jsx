import { useState } from 'react'
import useJson from './useJson'
import Zonas from './Zonas'
import Prancheta from './Prancheta'
import { corTexto } from './escala'
import { corDoTime, nomeDoTime } from './times'

function EscolhaDoTime({ casa, fora, foco, onFoco }) {
  const opcoes = [
    { id: 'casa', sigla: casa },
    { id: 'fora', sigla: fora },
  ]
  return (
    <div className="escolha" role="group" aria-label="Time analisado">
      {opcoes.map((o) => {
        const ativo = foco === o.id
        const cor = corDoTime(o.sigla)
        return (
          <button
            key={o.id}
            type="button"
            className={'escolha-botao' + (ativo ? ' escolha-botao-ativo' : '')}
            style={ativo ? { background: cor, borderColor: cor, color: corTexto(cor) } : undefined}
            aria-pressed={ativo}
            onClick={() => onFoco(o.id)}
          >
            {nomeDoTime(o.sigla)}
          </button>
        )
      })}
    </div>
  )
}

export default function AtaqueDoTime({ casa, fora, rotas }) {
  const [foco, setFoco] = useState('casa')
  const time = foco === 'casa' ? casa : fora
  const zonas = useJson(`/zonas_${time}.json`)
  const dadosRotas = rotas.dados && rotas.dados.times[time]

  return (
    <section className="secao">
      <div className="secao-topo">
        <h2>Como o {nomeDoTime(time)} ataca</h2>
        <EscolhaDoTime casa={casa} fora={fora} foco={foco} onFoco={setFoco} />
      </div>

      {zonas.erro && (
        <p className="aviso-erro">
          Não consegui carregar os dados de ataque do {nomeDoTime(time)}. Atualize a página ou tente de novo em alguns minutos.
        </p>
      )}
      {zonas.dados && (
        <>
          <h3 className="secao-sub">Onde os passes vão e quanto rendem</h3>
          <Zonas key={time} zonas={zonas.dados.zonas} />
        </>
      )}

      <h3 className="secao-sub">Rotas e receptores</h3>
      {rotas.erro && (
        <p className="aviso-erro">
          Não encontrei o arquivo rotas.json. Gere com gerar_rotas no notebook e atualize a página.
        </p>
      )}
      {rotas.dados && !dadosRotas && <p className="aviso-erro">Não há dados de rotas para o {nomeDoTime(time)}.</p>}
      {rotas.dados && dadosRotas && dadosRotas.rotas.length > 0 && (
        <Prancheta
          key={time}
          time={nomeDoTime(time)}
          dadosTime={dadosRotas}
          liga={rotas.dados.liga}
          temporada={rotas.dados.temporada}
        />
      )}
    </section>
  )
}
