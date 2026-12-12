import { corDoTime, nomeDoTime } from './times'
import './Lesoes.css'

const STATUS = {
  'Não treinou': 'Não treinou',
  Out: 'Fora',
  Doubtful: 'Provável desfalque',
  Questionable: 'Dúvida',
}

function Time({ time, jogadores }) {
  return (
    <div className="lesoes-time" style={{ borderTopColor: corDoTime(time) }}>
      <h3>{nomeDoTime(time)}</h3>
      {jogadores.length === 0 ? (
        <p className="lesoes-vazio">Nenhum jogador importante no boletim.</p>
      ) : (
        <ul>
          {jogadores.map((j) => (
            <li key={j.nome} className="lesoes-item">
              <span className="lesoes-nome">
                {j.nome} <span className="lesoes-pos">{j.posicao}</span>
              </span>
              <span className="lesoes-detalhe">
                <strong className={j.status === 'Out' || j.status === 'Doubtful' ? 'lesoes-fora' : ''}>{STATUS[j.status] || j.status}</strong>
                {j.lesao ? `, ${j.lesao.toLowerCase()}` : ''}
                {j.importancia >= 50 ? ', titular' : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function Lesoes({ lesoes, casa, fora, finalizado }) {
  const temLista = lesoes.casa.length > 0 || lesoes.fora.length > 0
  return (
    <section className="analise-secao">
      <h2>Lesões</h2>
      {lesoes.disponivel ? (
        <p className="analise-intro">
          Boletim de lesões da semana{finalizado ? ' (como estava antes do jogo)' : ''}. As lesões não entram direto na
          conta do modelo, mas a linha de aposta já as leva em conta, e é por ela que o efeito chega à previsão.
        </p>
      ) : (
        <p className="analise-intro">
          O boletim final desta semana ainda não saiu (a NFL divulga na sexta-feira). As lesões não entram direto na conta
          do modelo, mas a linha de aposta, que sai perto do jogo, já as leva em conta. Quem apenas não treinou aparece
          só como informação.
        </p>
      )}
      {temLista ? (
        <div className="lesoes">
          <Time time={casa} jogadores={lesoes.casa} />
          <Time time={fora} jogadores={lesoes.fora} />
        </div>
      ) : (
        <p className="lesoes-vazio">Nenhum jogador importante no boletim até agora.</p>
      )}
    </section>
  )
}
