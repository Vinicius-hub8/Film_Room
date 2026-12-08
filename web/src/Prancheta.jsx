import { useState } from 'react'
import './Prancheta.css'

const TERCOS = [
  { id: 'left', nome: 'Esquerda', cx: 66 },
  { id: 'middle', nome: 'Meio', cx: 200 },
  { id: 'right', nome: 'Direita', cx: 334 },
]

// Rota ilustrativa típica de cada faixa de profundidade (não são rotas reais do time).
const BANDAS = [
  { faixa: 'longo (20+)', rota: 'Go / post' },
  { faixa: 'médio (10-19)', rota: 'Dig / curl' },
  { faixa: 'curto (0-9)', rota: 'Slant / out curto' },
  { faixa: 'atrás da linha', rota: 'Screen / passe lateral' },
]

const LINHA = 420 // posição da linha de scrimmage no desenho

// Cada faixa sai de uma posição diferente dentro do terço, da esquerda para a direita:
// longo, médio, curto, atrás da linha. Assim as rotas não se cruzam no desenho.
const DESLOCAMENTO = {
  'longo (20+)': -45,
  'médio (10-19)': -15,
  'curto (0-9)': 15,
  'atrás da linha': 45,
}

function desenhoDaRota(faixa, cx) {
  const x0 = cx + DESLOCAMENTO[faixa]
  if (faixa === 'atrás da linha') {
    return { d: `M ${x0 + 14} 430 Q ${x0} 446 ${x0 - 14} 430`, inicio: [x0 + 14, 430], fim: [x0 - 14, 430], rotulo: [x0 - 14, 458] }
  }
  if (faixa === 'curto (0-9)') {
    return { d: `M ${x0} ${LINHA} L ${x0} 398 L ${x0 + 34} 362`, inicio: [x0, LINHA], fim: [x0 + 34, 362], rotulo: [x0 + 34, 350] }
  }
  if (faixa === 'médio (10-19)') {
    return { d: `M ${x0} ${LINHA} L ${x0} 290 L ${x0 + 50} 290`, inicio: [x0, LINHA], fim: [x0 + 50, 290], rotulo: [x0 + 50, 278] }
  }
  return { d: `M ${x0} ${LINHA} L ${x0} 200 L ${x0 + 30} 110`, inicio: [x0, LINHA], fim: [x0 + 30, 110], rotulo: [x0 + 30, 98] }
}

function hslParaHex(h, s, l) {
  s /= 100
  l /= 100
  const a = s * Math.min(l, 1 - l)
  const f = (n) => {
    const k = (n + h / 30) % 12
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(255 * c).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

function corDoEpa(epa) {
  if (epa === null || epa === undefined) return '#6b7280'
  const t = Math.max(0, Math.min(1, (epa + 1) / 2))
  return hslParaHex(t * 120, 60, 45)
}

function fmt(n) {
  return n === null || n === undefined ? '-' : n.toFixed(2)
}

function resumoMotion(zonasDoTerco, chave) {
  let alvos = 0
  let soma = 0
  for (const z of zonasDoTerco) {
    const m = z[chave]
    if (m.alvos > 0 && m.epa !== null) {
      alvos += m.alvos
      soma += m.epa * m.alvos
    }
  }
  return { alvos, epa: alvos > 0 ? soma / alvos : null }
}

export default function Prancheta({ zonas }) {
  const [terco, setTerco] = useState('middle')
  const [mostrarMotion, setMostrarMotion] = useState(true)

  const zonaDe = (lado, faixa) => zonas.find((z) => z.lado === lado && z.faixa === faixa)
  const zonasDoTerco = zonas.filter((z) => z.lado === terco)
  const com = resumoMotion(zonasDoTerco, 'com_motion')
  const sem = resumoMotion(zonasDoTerco, 'sem_motion')
  const escolhido = TERCOS.find((t) => t.id === terco)

  return (
    <div className="prancheta">
      <svg viewBox="0 0 400 540" className="campo-svg">
        <rect x="0" y="0" width="400" height="540" fill="#1f3d2b" />
        {[330, 240, 150, 60].map((y, i) => (
          <g key={y}>
            <line x1="0" y1={y} x2="400" y2={y} stroke="#ffffff" strokeOpacity="0.25" />
            <text x="6" y={y - 4} fill="#ffffff" fillOpacity="0.5" fontSize="10">
              {(i + 1) * 10}
            </text>
          </g>
        ))}
        <line x1="0" y1={LINHA} x2="400" y2={LINHA} stroke="#ffffff" strokeWidth="2" />

        {TERCOS.map((t) => (
          <rect
            key={t.id}
            x={t.cx - 66.5}
            y="0"
            width="133.5"
            height="540"
            fill={t.id === terco ? '#ffffff' : 'transparent'}
            fillOpacity="0.08"
            style={{ cursor: 'pointer' }}
            onClick={() => setTerco(t.id)}
          />
        ))}

        {TERCOS.map((t) =>
          BANDAS.map((b) => {
            const z = zonaDe(t.id, b.faixa)
            const { d, inicio, fim, rotulo } = desenhoDaRota(b.faixa, t.cx)
            const cor = corDoEpa(z ? z.epa : null)
            const ativo = t.id === terco
            return (
              <g key={t.id + b.faixa} opacity={ativo ? 1 : 0.3} style={{ pointerEvents: 'none' }}>
                <path d={d} stroke={cor} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx={inicio[0]} cy={inicio[1]} r="3.5" fill="#ffffff" />
                <circle cx={fim[0]} cy={fim[1]} r="6" fill={cor} />
                {ativo && (
                  <text x={rotulo[0]} y={rotulo[1]} fill="#ffffff" fontSize="11" fontWeight="bold" textAnchor="middle">
                    {fmt(z ? z.epa : null)}
                  </text>
                )}
              </g>
            )
          }),
        )}

        {mostrarMotion && (
          <g style={{ pointerEvents: 'none' }}>
            <path d="M 370 468 L 40 468" stroke="#ffca28" strokeWidth="3" strokeDasharray="8 6" fill="none" />
            <circle cx="40" cy="468" r="5" fill="#ffca28" />
            <text x="44" y="488" fill="#ffca28" fontSize="10">jet motion (ilustrativo)</text>
            <path d="M 200 506 Q 258 530 308 482" stroke="#ffca28" strokeWidth="3" strokeDasharray="8 6" fill="none" />
            <circle cx="308" cy="482" r="5" fill="#ffca28" />
            <text x="316" y="498" fill="#ffca28" fontSize="10">orbit</text>
          </g>
        )}

        <rect x="165" y="424" width="70" height="14" rx="4" fill="#cfd8dc" />
        <circle cx="200" cy="482" r="7" fill="#90caf9" />
        <circle cx="200" cy="506" r="7" fill="#90caf9" />
      </svg>

      <div className="prancheta-painel">
        <h3>Terço do campo: {escolhido.nome}</h3>
        <p className="dica">Clique em um terço do campo para ver as rotas dele.</p>
        <table>
          <thead>
            <tr><th>Faixa</th><th>Rota típica</th><th>EPA</th><th>Alvos</th></tr>
          </thead>
          <tbody>
            {BANDAS.map((b) => {
              const z = zonaDe(terco, b.faixa)
              return (
                <tr key={b.faixa}>
                  <td>{b.faixa}</td>
                  <td>{b.rota}</td>
                  <td>
                    <span className="bolinha" style={{ background: corDoEpa(z ? z.epa : null) }}></span>
                    {fmt(z ? z.epa : null)}
                  </td>
                  <td>{z ? z.alvos : 0}</td>
                </tr>
              )
            })}
          </tbody>
        </table>

        <h4>Motion neste terço (dados reais)</h4>
        <p>Com motion: EPA {fmt(com.epa)} em {com.alvos} passes</p>
        <p>Sem motion: EPA {fmt(sem.epa)} em {sem.alvos} passes</p>

        <label className="opcao">
          <input type="checkbox" checked={mostrarMotion} onChange={(e) => setMostrarMotion(e.target.checked)} />
          Mostrar motions ilustrativos no campo
        </label>

        <p className="aviso">
          Atenção: a cor de cada rota mostra o EPA real da zona, mas o desenho da rota e os motions são
          ilustrações. Os dados públicos informam onde a bola foi e se houve motion, não qual rota ou qual tipo de motion.
        </p>
      </div>
    </div>
  )
}
