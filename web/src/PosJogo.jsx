import { fmt } from './escala'
import { nomeDoTime } from './times'
import './PosJogo.css'

function plural(n, singular, plural) {
  return n === 1 ? singular : plural
}

function pct(conv, tent) {
  return tent > 0 ? `${Math.round((conv / tent) * 100)}%` : '-'
}

function textoDoMotivo(m, V, L) {
  const v = nomeDoTime(V)
  const l = nomeDoTime(L)
  switch (m.tipo) {
    case 'passe':
      return `Passe: o ${v} rendeu ${fmt(m.vencedor)} de EPA por jogada de passe, contra ${fmt(m.perdedor)} do ${l}.`
    case 'corrida':
      return `Corrida: o ${v} rendeu ${fmt(m.vencedor)} de EPA por jogada de corrida, contra ${fmt(m.perdedor)} do ${l}.`
    case 'viradas':
      return `Viradas de posse: o ${v} perdeu a bola ${m.vencedor} ${plural(m.vencedor, 'vez', 'vezes')} e o ${l}, ${m.perdedor}.`
    case 'sacks':
      return `Pressão no quarterback: o ${v} sofreu ${m.vencedor} ${plural(m.vencedor, 'sack', 'sacks')} e o ${l}, ${m.perdedor}.`
    case 'terceiros':
      return `Terceiros downs: o ${v} converteu ${m.conv_v} de ${m.tent_v} (${pct(m.conv_v, m.tent_v)}), contra ${m.conv_l} de ${m.tent_l} (${pct(m.conv_l, m.tent_l)}) do ${l}.`
    case 'explosivas':
      return `Jogadas explosivas: ${m.vencedor} do ${v} contra ${m.perdedor} do ${l}.`
    default:
      return m.tipo
  }
}

function Linha({ rotulo, casa, fora, melhor }) {
  return (
    <tr>
      <th scope="row">{rotulo}</th>
      <td className={'num' + (melhor === 'casa' ? ' posjogo-melhor' : '')}>{casa}</td>
      <td className={'num' + (melhor === 'fora' ? ' posjogo-melhor' : '')}>{fora}</td>
    </tr>
  )
}

function quem(a, b, menorMelhor = false) {
  if (a === b) return null
  const casaMelhor = menorMelhor ? a < b : a > b
  return casaMelhor ? 'casa' : 'fora'
}

export default function PosJogo({ jogo }) {
  const pj = jogo.pos_jogo
  if (!pj) return null
  const c = pj.resumo.casa
  const f = pj.resumo.fora
  const perdedor = pj.vencedor === jogo.casa ? jogo.fora : jogo.casa

  return (
    <section className="analise-secao">
      <h2>O que decidiu o jogo</h2>
      {pj.vencedor ? (
        <p className="analise-intro">
          O {nomeDoTime(pj.vencedor)} venceu o {nomeDoTime(perdedor)} por {pj.margem} pontos. Estas foram as maiores
          vantagens dele nas estatísticas da partida.
        </p>
      ) : (
        <p className="analise-intro">O jogo terminou empatado.</p>
      )}

      {pj.vencedor && pj.motivos.length > 0 && (
        <ul className="posjogo-motivos">
          {pj.motivos.map((m) => (
            <li key={m.tipo}>{textoDoMotivo(m, pj.vencedor, perdedor)}</li>
          ))}
        </ul>
      )}
      {pj.vencedor && pj.motivos.length === 0 && (
        <p>
          As estatísticas ficaram parecidas entre os dois times. O resultado foi decidido por detalhes que esta análise
          não mede.
        </p>
      )}

      <table className="posjogo-tabela">
        <thead>
          <tr>
            <th scope="col">Estatística do jogo</th>
            <th scope="col">{jogo.casa}</th>
            <th scope="col">{jogo.fora}</th>
          </tr>
        </thead>
        <tbody>
          <Linha rotulo="Jardas" casa={c.jardas} fora={f.jardas} melhor={quem(c.jardas, f.jardas)} />
          <Linha
            rotulo="EPA por jogada de passe"
            casa={fmt(c.passe_epa)}
            fora={fmt(f.passe_epa)}
            melhor={quem(c.passe_epa, f.passe_epa)}
          />
          <Linha
            rotulo="EPA por jogada de corrida"
            casa={fmt(c.corrida_epa)}
            fora={fmt(f.corrida_epa)}
            melhor={quem(c.corrida_epa, f.corrida_epa)}
          />
          <Linha rotulo="Viradas de posse sofridas" casa={c.viradas} fora={f.viradas} melhor={quem(c.viradas, f.viradas, true)} />
          <Linha rotulo="Sacks sofridos" casa={c.sacks} fora={f.sacks} melhor={quem(c.sacks, f.sacks, true)} />
          <Linha
            rotulo="Terceiros downs convertidos"
            casa={`${c.terc_conv} de ${c.terc_tent}`}
            fora={`${f.terc_conv} de ${f.terc_tent}`}
            melhor={quem(c.terc_conv / Math.max(c.terc_tent, 1), f.terc_conv / Math.max(f.terc_tent, 1))}
          />
          <Linha rotulo="Jogadas explosivas" casa={c.explosivas} fora={f.explosivas} melhor={quem(c.explosivas, f.explosivas)} />
        </tbody>
      </table>

      <p className="posjogo-aviso">
        Essas diferenças acompanharam o resultado, mas não provam a causa: um time que está ganhando também tende a ter
        números melhores. Jogadas explosivas são passes de 20 jardas ou mais e corridas de 10 ou mais.
      </p>
    </section>
  )
}
