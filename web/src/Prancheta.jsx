import { useState } from 'react'
import { corDoEpa, fmt } from './escala'
import './Prancheta.css'

const LINHA = 420 // linha de scrimmage no desenho

// Nome em português e desenho ilustrativo de cada rota (pontos do caminho, de baixo para cima).
// O desenho é só uma ideia do formato da rota; a posição exata varia de jogada para jogada.
const ROTAS = {
  GO: { nome: 'Go (vertical)', pontos: [[130, 420], [130, 110]] },
  POST: { nome: 'Post', pontos: [[130, 420], [130, 285], [205, 195]] },
  CORNER: { nome: 'Corner', pontos: [[130, 420], [130, 285], [65, 205]] },
  'HITCH/CURL': { nome: 'Hitch / curl', pontos: [[130, 420], [130, 310], [146, 326]] },
  'QUICK OUT': { nome: 'Out rápido', pontos: [[130, 420], [130, 388], [55, 388]] },
  'DEEP OUT': { nome: 'Out profundo', pontos: [[130, 420], [130, 270], [55, 270]] },
  'IN/DIG': { nome: 'In / dig', pontos: [[130, 420], [130, 285], [235, 285]] },
  SLANT: { nome: 'Slant', pontos: [[130, 420], [130, 406], [195, 350]] },
  'SHALLOW CROSS/DRAG': { nome: 'Cross raso / drag', pontos: [[130, 420], [136, 402], [250, 396], [350, 392]] },
  SWING: { nome: 'Swing', pontos: [[200, 506], [130, 512], [75, 470], [62, 400]] },
  SCREEN: { nome: 'Screen', pontos: [[130, 425], [112, 440], [95, 446]] },
  WHEEL: { nome: 'Wheel', pontos: [[200, 506], [120, 490], [68, 430], [62, 300], [68, 130]] },
  'TEXAS/ANGLE': { nome: 'Texas / angle', pontos: [[200, 506], [185, 440], [140, 398]] },
}

function nomeDaRota(id) {
  return ROTAS[id] ? ROTAS[id].nome : id
}

function pctTexto(p) {
  return `${Math.round(p * 100)}%`
}

function Campo({ rota, dados, mostrarMotion }) {
  const desenho = ROTAS[rota]
  const cor = corDoEpa(dados ? dados.epa : null)
  const pontos = desenho ? desenho.pontos : []
  const d = pontos.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ')
  const inicio = pontos[0]
  const fim = pontos[pontos.length - 1]

  return (
    <svg
      viewBox="0 0 400 540"
      className="prancheta-campo"
      role="img"
      aria-label={`Campo com o desenho ilustrativo da rota ${nomeDaRota(rota)}`}
    >
      <rect x="0" y="0" width="400" height="540" fill="#234a33" />
      {[330, 240, 150, 60].map((y, i) => (
        <g key={y}>
          <line x1="0" y1={y} x2="400" y2={y} stroke="#ffffff" strokeOpacity="0.25" />
          <text x="6" y={y - 4} fill="#ffffff" fillOpacity="0.5" fontSize="10">
            {(i + 1) * 10}
          </text>
        </g>
      ))}
      <line x1="0" y1={LINHA} x2="400" y2={LINHA} stroke="#ffffff" strokeWidth="2" />

      {mostrarMotion && (
        <g>
          <path d="M 370 468 L 40 468" stroke="#ffca28" strokeWidth="3" strokeDasharray="8 6" fill="none" />
          <circle cx="40" cy="468" r="5" fill="#ffca28" />
          <text x="44" y="488" fill="#ffca28" fontSize="10">jet motion (ilustrativo)</text>
        </g>
      )}

      <rect x="165" y="424" width="70" height="14" rx="4" fill="#cfd8dc" />
      <circle cx="200" cy="482" r="7" fill="#90caf9" />
      <circle cx="200" cy="506" r="7" fill="#90caf9" />

      {desenho && (
        <g>
          <path d={d} stroke={cor} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={inicio[0]} cy={inicio[1]} r="4" fill="#ffffff" />
          <circle cx={fim[0]} cy={fim[1]} r="7" fill={cor} />
          {dados && (
            <text x={fim[0]} y={fim[1] - 14} fill="#ffffff" fontSize="14" fontWeight="bold" textAnchor="middle">
              {pctTexto(dados.pct)}
            </text>
          )}
        </g>
      )}
    </svg>
  )
}

export default function Prancheta({ time, dadosTime, liga, temporada }) {
  const [rota, setRota] = useState(null)
  const [jogadorId, setJogadorId] = useState(null)
  const [mostrarMotion, setMostrarMotion] = useState(false)

  const rotasDoTime = dadosTime.rotas
  const rotaAtual = rota && rotasDoTime.find((r) => r.rota === rota) ? rota : rotasDoTime[0].rota
  const resumoRota = rotasDoTime.find((r) => r.rota === rotaAtual)

  // Jogadores que foram alvo nesta rota, do que mais recebeu para o que menos recebeu.
  const naRota = dadosTime.jogadores
    .map((j) => ({ jogador: j, rota: j.rotas.find((r) => r.rota === rotaAtual) }))
    .filter((x) => x.rota)
    .sort((a, b) => b.rota.alvos - a.rota.alvos)

  const jogadorSel =
    dadosTime.jogadores.find((j) => j.id === jogadorId) || (naRota.length > 0 ? naRota[0].jogador : dadosTime.jogadores[0])

  return (
    <div className="prancheta">
      <div>
        <Campo rota={rotaAtual} dados={resumoRota} mostrarMotion={mostrarMotion} />
        <label className="prancheta-opcao">
          <input type="checkbox" checked={mostrarMotion} onChange={(e) => setMostrarMotion(e.target.checked)} />
          Mostrar um motion ilustrativo
        </label>
      </div>

      <div className="prancheta-painel">
        <h4>Rotas do {time} em {temporada}</h4>
        <ul className="rotas-lista">
          {rotasDoTime.map((r) => {
            const ativa = r.rota === rotaAtual
            return (
              <li key={r.rota}>
                <button
                  type="button"
                  className={'rota-chip' + (ativa ? ' rota-chip-ativa' : '')}
                  aria-pressed={ativa}
                  onClick={() => setRota(r.rota)}
                >
                  <span className="rota-chip-nome">{nomeDaRota(r.rota)}</span>
                  <span className="rota-chip-dado num">
                    {pctTexto(r.pct)} de {r.alvos}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        <h3>{nomeDaRota(rotaAtual)}</h3>
        <p className="prancheta-resumo">
          {pctTexto(resumoRota.pct)} dos passes nesta rota foram completos ({resumoRota.completos} de {resumoRota.alvos}),
          com EPA médio de {fmt(resumoRota.epa)}.
          {liga && liga[rotaAtual] !== undefined ? ` A média da liga é ${pctTexto(liga[rotaAtual])}.` : ''}
        </p>

        <h4>Quem foi alvo nesta rota</h4>
        <table className="prancheta-tabela">
          <thead>
            <tr>
              <th scope="col">Jogador</th>
              <th scope="col">Alvos</th>
              <th scope="col">Completos</th>
              <th scope="col">Acerto</th>
              <th scope="col">EPA</th>
            </tr>
          </thead>
          <tbody>
            {naRota.map(({ jogador, rota: r }) => (
              <tr key={jogador.id} className={jogador.id === jogadorSel.id ? 'linha-ativa' : ''}>
                <th scope="row">
                  <button type="button" className="link-botao" onClick={() => setJogadorId(jogador.id)}>
                    {jogador.nome}
                  </button>
                </th>
                <td className="num">{r.alvos}</td>
                <td className="num">{r.completos}</td>
                <td className={'num' + (r.alvos < 5 ? ' poucos' : '')}>{pctTexto(r.pct)}</td>
                <td className="num">{fmt(r.epa)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {jogadorSel && (
          <>
            <h4>Rotas de {jogadorSel.nome}</h4>
            <ul className="rotas-jogador">
              {jogadorSel.rotas.map((r) => (
                <li key={r.rota}>
                  <button
                    type="button"
                    className={'rota-linha' + (r.rota === rotaAtual ? ' rota-linha-ativa' : '')}
                    onClick={() => setRota(r.rota)}
                  >
                    <span className="rota-linha-nome">{nomeDaRota(r.rota)}</span>
                    <span className="rota-linha-barra" aria-hidden="true">
                      <span style={{ width: `${Math.round(r.pct * 100)}%` }}></span>
                    </span>
                    <span className={'rota-linha-dado num' + (r.alvos < 5 ? ' poucos' : '')}>
                      {pctTexto(r.pct)} de {r.alvos}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        <p className="prancheta-aviso">
          Só se conhece a rota do jogador que recebeu o passe, então os números contam alvos, não todas as rotas
          corridas. Percentuais com menos de 5 alvos aparecem esmaecidos porque variam muito. O desenho da rota é uma
          ilustração do formato. Os dados de rota ainda não existem para 2026, por isso esta parte usa {temporada}.
        </p>
      </div>
    </div>
  )
}
