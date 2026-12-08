import { useEffect, useState } from 'react'
import './Previsao.css'

function textoDoFator(id, casa, fora) {
  const textos = {
    casa_passe: `Passe do ${casa} contra a defesa aérea do ${fora}`,
    casa_corrida: `Corrida do ${casa} contra a defesa terrestre do ${fora}`,
    fora_passe: `Passe do ${fora} contra a defesa aérea do ${casa}`,
    fora_corrida: `Corrida do ${fora} contra a defesa terrestre do ${casa}`,
  }
  return textos[id]
}

function ItemPerfil({ item }) {
  return (
    <li>
      {item.lado}: {item.metrica} ({item.rank}º de {item.n_times})
    </li>
  )
}

function Perfil({ time, perfil }) {
  if (!perfil) return null
  return (
    <div className="perfil">
      <h4>{time}</h4>
      <p className="rotulo-forca">Pontos fortes</p>
      <ul>
        {perfil.forcas.length
          ? perfil.forcas.map((i) => <ItemPerfil key={i.lado + i.metrica} item={i} />)
          : <li>nenhum destaque</li>}
      </ul>
      <p className="rotulo-fraqueza">Pontos fracos</p>
      <ul>
        {perfil.fraquezas.length
          ? perfil.fraquezas.map((i) => <ItemPerfil key={i.lado + i.metrica} item={i} />)
          : <li>nenhum destaque</li>}
      </ul>
    </div>
  )
}

export default function Previsao() {
  const [dados, setDados] = useState(null)
  const [perfis, setPerfis] = useState(null)
  const [casa, setCasa] = useState('SEA')
  const [fora, setFora] = useState('SF')

  useEffect(() => {
    fetch('/previsoes.json').then((r) => r.json()).then(setDados)
    fetch('/perfis.json').then((r) => r.json()).then(setPerfis).catch(() => setPerfis(null))
  }, [])

  if (!dados) return <p>Carregando previsões...</p>

  const p = casa !== fora ? dados.previsoes[`${casa}_${fora}`] : null

  const seletor = (valor, mudar) => (
    <select value={valor} onChange={(e) => mudar(e.target.value)}>
      {dados.times.map((t) => (
        <option key={t} value={t}>{t}</option>
      ))}
    </select>
  )

  let corpo = <p>Escolha dois times diferentes.</p>
  if (p) {
    const favorito = p.prob_casa >= 0.5 ? casa : fora
    const probFavorito = Math.max(p.prob_casa, 1 - p.prob_casa)
    const pontos = Math.abs(p.margem).toFixed(1)
    const fatores = Object.entries(p.fatores)
      .map(([id, valor]) => ({ id, valor }))
      .sort((a, b) => Math.abs(b.valor) - Math.abs(a.valor))
    const maior = Math.max(...fatores.map((f) => Math.abs(f.valor)))

    corpo = (
      <>
        <div className="barra">
          <div className="barra-casa" style={{ width: `${p.prob_casa * 100}%` }}>
            {casa} {Math.round(p.prob_casa * 100)}%
          </div>
          <div className="barra-fora">
            {fora} {Math.round((1 - p.prob_casa) * 100)}%
          </div>
        </div>
        <p>
          Favorito: <strong>{favorito}</strong> ({Math.round(probFavorito * 100)}%), por cerca de {pontos} pontos.
        </p>
        <h3>Por quê</h3>
        <ul className="fatores">
          {fatores.map((f) => (
            <li key={f.id}>
              <span>{textoDoFator(f.id, casa, fora)}: favorece o <strong>{f.valor >= 0 ? casa : fora}</strong></span>
              <div className="fator-barra">
                <div
                  className={f.valor >= 0 ? 'fator-casa' : 'fator-fora'}
                  style={{ width: `${(Math.abs(f.valor) / maior) * 100}%` }}
                ></div>
              </div>
            </li>
          ))}
        </ul>
        {perfis && (
          <>
            <h3>Forças e fraquezas</h3>
            <div className="perfis">
              <Perfil time={casa} perfil={perfis.perfis[casa]} />
              <Perfil time={fora} perfil={perfis.perfis[fora]} />
            </div>
          </>
        )}
        <p className="aviso">
          Modelo simples, baseado no desempenho médio dos times na temporada {dados.temporada}. Não considera lesões, quarterback nem descanso.
        </p>
      </>
    )
  }

  return (
    <div className="previsao">
      <h2>Previsão do jogo</h2>
      <div className="escolha">
        <label>Casa {seletor(casa, setCasa)}</label>
        <label>Visitante {seletor(fora, setFora)}</label>
      </div>
      {corpo}
    </div>
  )
}
