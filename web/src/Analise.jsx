import { corDoTime, nomeDoTime } from './times'
import { fmt } from './escala'
import './Analise.css'

function textoDoFator(id, casa, fora) {
  const c = nomeDoTime(casa)
  const f = nomeDoTime(fora)
  const textos = {
    casa_passe: `Passe do ${c} contra a defesa aérea do ${f}`,
    casa_corrida: `Corrida do ${c} contra a defesa terrestre do ${f}`,
    fora_passe: `Passe do ${f} contra a defesa aérea do ${c}`,
    fora_corrida: `Corrida do ${f} contra a defesa terrestre do ${c}`,
  }
  return textos[id] || id
}

function Fatores({ previsao, casa, fora }) {
  const lista = Object.entries(previsao.fatores)
    .map(([id, valor]) => ({ id, valor }))
    .sort((a, b) => Math.abs(b.valor) - Math.abs(a.valor))
  const maior = Math.max(...lista.map((f) => Math.abs(f.valor)), 0.0001)

  return (
    <section className="analise-secao">
      <h2>Por que o modelo pensa assim</h2>
      <p className="analise-intro">
        Cada barra mostra o quanto um confronto pesou na previsão e cresce para o lado do time que ele favorece.
      </p>
      <ul className="fatores">
        {lista.map((f) => {
          const favoreceCasa = f.valor >= 0
          const largura = `${(Math.abs(f.valor) / maior) * 100}%`
          const quem = favoreceCasa ? casa : fora
          return (
            <li key={f.id} className="fator">
              <div>
                <p className="fator-texto">{textoDoFator(f.id, casa, fora)}</p>
                <p className="fator-quem">Favorece o {nomeDoTime(quem)}</p>
              </div>
              <div className="fator-eixo" aria-hidden="true">
                <div className="fator-meia fator-meia-esq">
                  {favoreceCasa && <span style={{ width: largura, background: corDoTime(casa) }}></span>}
                </div>
                <div className="fator-meia fator-meia-dir">
                  {!favoreceCasa && <span style={{ width: largura, background: corDoTime(fora) }}></span>}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Grupo({ titulo, itens, tipo }) {
  return (
    <div className={`perfil-grupo perfil-grupo-${tipo}`}>
      <h4>{titulo}</h4>
      {itens.length === 0 ? (
        <p className="perfil-vazio">Nenhum destaque nesta temporada.</p>
      ) : (
        <ul>
          {itens.map((i) => (
            <li key={i.lado + i.metrica} className="perfil-item">
              <span className="perfil-posicao num">{i.rank}º</span>
              <span>
                <span className="perfil-nome">
                  {i.lado}: {i.metrica}
                </span>
                <span className="perfil-dado num">
                  EPA {fmt(i.epa)} contra {fmt(i.liga)} da liga
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Perfil({ time, perfil }) {
  if (!perfil) return null
  return (
    <div className="perfil" style={{ borderTopColor: corDoTime(time) }}>
      <h3>{nomeDoTime(time)}</h3>
      <Grupo titulo="Pontos fortes" itens={perfil.forcas} tipo="forte" />
      <Grupo titulo="Pontos fracos" itens={perfil.fraquezas} tipo="fraco" />
    </div>
  )
}

export default function Analise({ previsao, perfis, casa, fora }) {
  return (
    <>
      <Fatores previsao={previsao} casa={casa} fora={fora} />
      <section className="analise-secao">
        <h2>Forças e fraquezas</h2>
        <p className="analise-intro">
          A posição é o ranking do time entre os 32 em cada situação, usando o EPA por jogada. O 1º é o melhor da liga.
        </p>
        {perfis ? (
          <div className="perfis">
            <Perfil time={casa} perfil={perfis.perfis[casa]} />
            <Perfil time={fora} perfil={perfis.perfis[fora]} />
          </div>
        ) : (
          <p className="aviso-erro">
            Não encontrei o arquivo perfis.json. Gere com gerar_perfis no notebook e atualize a página.
          </p>
        )}
      </section>
    </>
  )
}
