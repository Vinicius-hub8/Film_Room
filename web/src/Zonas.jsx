import { useState } from 'react'
import { corDoEpa, corTexto, fmt } from './escala'
import './Zonas.css'

const FAIXAS = [
  { id: 'longo (20+)', nome: 'Longo', detalhe: '20 jardas ou mais' },
  { id: 'médio (10-19)', nome: 'Médio', detalhe: '10 a 19 jardas' },
  { id: 'curto (0-9)', nome: 'Curto', detalhe: '0 a 9 jardas' },
  { id: 'atrás da linha', nome: 'Atrás da linha', detalhe: 'screens e passes laterais' },
]

const LADOS = [
  { id: 'left', nome: 'Esquerda' },
  { id: 'middle', nome: 'Meio' },
  { id: 'right', nome: 'Direita' },
]

function nomeDaFaixa(id) {
  return FAIXAS.find((f) => f.id === id).nome
}

function nomeDoLado(id) {
  return LADOS.find((l) => l.id === id).nome.toLowerCase()
}

export default function Zonas({ zonas }) {
  // Começa na zona mais usada, para a tela nunca abrir vazia.
  const [sel, setSel] = useState(() => zonas.reduce((a, b) => (b.alvos > a.alvos ? b : a)))

  const porcentagem = sel.completos !== null ? Math.round(sel.completos * 100) : null

  return (
    <div className="zonas">
      <div>
        <div className="zonas-grade">
          <span></span>
          {LADOS.map((l) => (
            <span key={l.id} className="zonas-cabecalho">
              {l.nome}
            </span>
          ))}
          {FAIXAS.map((f) => (
            <FaixaLinha key={f.id} faixa={f} zonas={zonas} sel={sel} onSel={setSel} />
          ))}
        </div>
        <div className="zonas-legenda">
          <span>Rende menos</span>
          <span className="zonas-gradiente" style={{ background: `linear-gradient(90deg, ${corDoEpa(-0.7)}, ${corDoEpa(0)}, ${corDoEpa(0.7)})` }}></span>
          <span>Rende mais</span>
        </div>
      </div>

      <div className="zonas-detalhe">
        <h3>
          {nomeDaFaixa(sel.faixa)}, {nomeDoLado(sel.lado)}
        </h3>
        <p className="zonas-epa">
          <span className="zonas-epa-num num">{fmt(sel.epa)}</span>
          <span>EPA médio por passe</span>
        </p>
        <p>
          {sel.alvos} passes{porcentagem !== null ? `, ${porcentagem}% completos` : ''}
        </p>

        <h4>Quem recebe mais</h4>
        {sel.top_receptores.length === 0 ? (
          <p className="zonas-vazio">Nenhum passe nesta zona.</p>
        ) : (
          <ul className="zonas-lista">
            {sel.top_receptores.map((r) => (
              <li key={r.nome}>
                <span>{r.nome}</span>
                <span className="num">{r.alvos} passes</span>
              </li>
            ))}
          </ul>
        )}

        <h4>Efeito do motion</h4>
        <div className="zonas-motion">
          <div>
            <p className="zonas-motion-num num">{fmt(sel.com_motion.epa)}</p>
            <p>com motion, em {sel.com_motion.alvos} passes</p>
          </div>
          <div>
            <p className="zonas-motion-num num">{fmt(sel.sem_motion.epa)}</p>
            <p>sem motion, em {sel.sem_motion.alvos} passes</p>
          </div>
        </div>
      </div>
    </div>
  )
}

function FaixaLinha({ faixa, zonas, sel, onSel }) {
  return (
    <>
      <span className="zonas-faixa">
        <strong>{faixa.nome}</strong>
        <span>{faixa.detalhe}</span>
      </span>
      {LADOS.map((l) => {
        const z = zonas.find((x) => x.faixa === faixa.id && x.lado === l.id)
        const cor = corDoEpa(z.epa)
        const ativa = sel.faixa === z.faixa && sel.lado === z.lado
        return (
          <button
            key={l.id}
            type="button"
            className={'zonas-celula' + (ativa ? ' zonas-celula-ativa' : '')}
            style={{ background: cor, color: corTexto(cor) }}
            aria-pressed={ativa}
            aria-label={`${faixa.nome}, ${l.nome.toLowerCase()}: EPA ${fmt(z.epa)}, ${z.alvos} passes`}
            onClick={() => onSel(z)}
          >
            <strong className="num">{fmt(z.epa)}</strong>
            <span>{z.alvos} passes</span>
          </button>
        )
      })}
    </>
  )
}
