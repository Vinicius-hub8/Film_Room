import { Fragment, useEffect, useState } from 'react'
import './App.css'
import Previsao from './Previsao'

const FAIXAS = ['longo (20+)', 'médio (10-19)', 'curto (0-9)', 'atrás da linha']
const LADOS = [
  { id: 'left', nome: 'Esquerda' },
  { id: 'middle', nome: 'Meio' },
  { id: 'right', nome: 'Direita' },
]

function corDoEpa(epa) {
  if (epa === null || epa === undefined) return '#2a2d36'
  const t = Math.max(0, Math.min(1, (epa + 1) / 2))
  return `hsl(${t * 120}, 55%, 35%)`
}

function fmt(n) {
  return n === null || n === undefined ? '-' : n.toFixed(2)
}

function Campo({ zonas, selecionada, onSelecionar }) {
  return (
    <div className="campo">
      <div></div>
      {LADOS.map((l) => (
        <div key={l.id} className="rotulo">{l.nome}</div>
      ))}
      {FAIXAS.map((faixa) => (
        <Fragment key={faixa}>
          <div className="rotulo">{faixa}</div>
          {LADOS.map((l) => {
            const z = zonas.find((x) => x.faixa === faixa && x.lado === l.id)
            const ativa = selecionada && selecionada.faixa === faixa && selecionada.lado === l.id
            return (
              <button
                key={faixa + l.id}
                className={'zona' + (ativa ? ' ativa' : '')}
                style={{ background: corDoEpa(z.epa) }}
                onClick={() => onSelecionar(z)}
              >
                <strong>{fmt(z.epa)}</strong>
                <span>{z.alvos} alvos</span>
              </button>
            )
          })}
        </Fragment>
      ))}
    </div>
  )
}

function Detalhe({ zona }) {
  if (!zona) return <p>Clique em uma zona do campo.</p>
  return (
    <div className="detalhe">
      <h2>{zona.faixa} · {zona.lado}</h2>
      <p>{zona.alvos} passes · EPA {fmt(zona.epa)} · {zona.completos !== null ? Math.round(zona.completos * 100) + '% completos' : '-'}</p>
      <h3>Receptores mais visados</h3>
      <ul>
        {zona.top_receptores.map((r) => (
          <li key={r.nome}>{r.nome}: {r.alvos}</li>
        ))}
      </ul>
      <h3>Motion</h3>
      <p>Com motion: EPA {fmt(zona.com_motion.epa)} ({zona.com_motion.alvos} passes)</p>
      <p>Sem motion: EPA {fmt(zona.sem_motion.epa)} ({zona.sem_motion.alvos} passes)</p>
    </div>
  )
}

function App() {
  const [times, setTimes] = useState([])
  const [time, setTime] = useState('SEA')
  const [dados, setDados] = useState(null)
  const [selecionada, setSelecionada] = useState(null)

  useEffect(() => {
    fetch('/times.json').then((r) => r.json()).then(setTimes)
  }, [])

  useEffect(() => {
    setSelecionada(null)
    fetch(`/zonas_${time}.json`).then((r) => r.json()).then(setDados)
  }, [time])

  if (!dados) return <p>Carregando...</p>

  return (
    <div className="app">
      <h1>Film Room</h1>
      <Previsao />
      <h2>
        Mapa de zonas:{' '}
        <select value={time} onChange={(e) => setTime(e.target.value)}>
          {times.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </h2>
      <div className="layout">
        <Campo zonas={dados.zonas} selecionada={selecionada} onSelecionar={setSelecionada} />
        <Detalhe zona={selecionada} />
      </div>
    </div>
  )
}

export default App
