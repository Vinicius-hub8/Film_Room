import { corDoTime, nomeDoTime } from './times'
import { fmt } from './escala'
import './Analise.css'

function fmt1(n) {
  return n === null || n === undefined ? '-' : n.toFixed(1).replace('.', ',')
}

function textoDoFator(id, e, casa, fora) {
  const c = nomeDoTime(casa)
  const f = nomeDoTime(fora)
  switch (id) {
    case 'spread_line': {
      if (e.linha === null || e.linha === undefined) return 'Linha das casas de aposta'
      if (e.linha === 0) return 'Linha das casas de aposta: jogo sem favorito'
      const fav = e.linha > 0 ? c : f
      return `Linha das casas de aposta: ${fav} favorito por ${fmt1(Math.abs(e.linha))} pontos`
    }
    case 'dif_elo':
      return `Força geral (Elo): ${c} ${e.elo_casa} contra ${f} ${e.elo_fora}`
    case 'dif_pf':
      return `Pontos marcados nos últimos 5 jogos: ${c} ${fmt1(e.pf_casa)} contra ${f} ${fmt1(e.pf_fora)}`
    case 'dif_pa':
      return `Pontos sofridos nos últimos 5 jogos: ${c} ${fmt1(e.pa_casa)} contra ${f} ${fmt1(e.pa_fora)} (menos é melhor)`
    case 'dif_rest':
      return e.descanso_casa === null || e.descanso_casa === undefined
        ? 'Descanso entre os jogos (considerado igual para os dois)'
        : `Descanso: ${c} ${e.descanso_casa} dias contra ${f} ${e.descanso_fora}`
    default:
      return id
  }
}

function pontosTexto(v) {
  return Math.abs(v).toFixed(1).replace('.', ',')
}

function ComoChegou({ previsao, casa, fora, passado }) {
  const nomeCasa = nomeDoTime(casa)
  const pFinal = Math.round(previsao.prob_casa * 100)
  const pBase = Math.round(previsao.base * 100)
  const e = previsao.entradas || {}
  const neutro = Boolean(previsao.neutro)

  const lista = Object.entries(previsao.pontos)
    .map(([id, valor]) => ({ id, valor }))
    .sort((a, b) => Math.abs(b.valor) - Math.abs(a.valor))
  const maior = Math.max(...lista.map((f) => Math.abs(f.valor)), 0.1)

  let mercadoTexto = null
  if (previsao.mercado !== null && previsao.mercado !== undefined) {
    const pm = Math.round(previsao.mercado * 100)
    mercadoTexto =
      pm >= 50
        ? `Para comparar, as odds das casas de aposta davam ${pm}% ao ${nomeCasa}.`
        : `Para comparar, as odds das casas de aposta davam ${100 - pm}% ao ${nomeDoTime(fora)}.`
  }

  return (
    <section className="analise-secao">
      <h2>
        {passado ? 'Como o modelo chegou' : 'Como o modelo chega'} a {pFinal}% para o {nomeCasa}
      </h2>
      <p className="analise-intro">
        {neutro
          ? 'Este jogo é em campo neutro, então nenhum time tem a vantagem de jogar em casa e o ponto de partida é 50% para cada lado.'
          : `Todo jogo começa de um ponto de partida: com dois times médios, o time da casa tem ${pBase}% de chance, por causa do mando de campo.`}{' '}
        Daí cada número abaixo empurra essa chance para um lado ou para o outro, em pontos percentuais (de 57% para 60%
        são 3 pontos percentuais). A soma leva ao resultado final.
      </p>
      {previsao.com_linha ? (
        <p className="analise-intro">
          O número que mais pesa costuma ser a linha de aposta. As casas já levam em conta lesões, quarterback e o que
          aparece nos treinos, por isso ela é a melhor informação disponível. Nos testes de 2016 a 2025, o modelo com a
          linha acertou 66,6% dos jogos.
        </p>
      ) : (
        <p className="analise-intro">
          Este jogo ainda não tem linha de aposta, então o modelo usa só quatro números: Elo, pontos marcados e sofridos nos
          últimos 5 jogos e descanso. Sem a linha ele é menos preciso: nos testes de 2016 a 2025, acertou 64,4% dos
          jogos.
        </p>
      )}

      <ul className="passos">
        <li className="passo passo-extremo">
          <div>
            <p className="passo-texto">{neutro ? 'Ponto de partida: campo neutro' : 'Ponto de partida: mando de campo'}</p>
            <p className="passo-detalhe">
              {nomeCasa} {pBase}% e {nomeDoTime(fora)} {100 - pBase}%
            </p>
          </div>
        </li>

        {lista.map((f) => {
          const favoreceCasa = f.valor >= 0
          const quem = favoreceCasa ? casa : fora
          const pouco = Math.abs(f.valor) < 0.5
          return (
            <li key={f.id} className="passo">
              <div>
                <p className="passo-texto">{textoDoFator(f.id, e, casa, fora)}</p>
                <p className="passo-detalhe">
                  {pouco
                    ? 'Quase não muda a chance'
                    : `Favorece o ${nomeDoTime(quem)}: ${pontosTexto(f.valor)} ${Math.abs(f.valor).toFixed(1) === '1.0' ? 'ponto percentual' : 'pontos percentuais'}`}
                </p>
              </div>
              <div className="fator-eixo" aria-hidden="true">
                <div className="fator-meia fator-meia-esq">
                  {favoreceCasa && (
                    <span style={{ width: `${(Math.abs(f.valor) / maior) * 100}%`, background: corDoTime(casa) }}></span>
                  )}
                </div>
                <div className="fator-meia fator-meia-dir">
                  {!favoreceCasa && (
                    <span style={{ width: `${(Math.abs(f.valor) / maior) * 100}%`, background: corDoTime(fora) }}></span>
                  )}
                </div>
              </div>
            </li>
          )
        })}

        <li className="passo passo-extremo">
          <div>
            <p className="passo-texto">Resultado final</p>
            <p className="passo-detalhe">
              {nomeCasa} {pFinal}% e {nomeDoTime(fora)} {100 - pFinal}%
            </p>
          </div>
        </li>
      </ul>

      <p className="analise-nota">
        As barras crescem para o lado do time que o número favorece (a casa à esquerda). Os valores são arredondados, então
        a soma pode diferir em 1 ponto. {mercadoTexto || ''}
      </p>
    </section>
  )
}

const LINHAS = [
  { id: 'ataque_passe', nome: 'Ataque de passe', melhor: 'alto' },
  { id: 'ataque_corrida', nome: 'Ataque de corrida', melhor: 'alto' },
  { id: 'defesa_passe', nome: 'Defesa de passe', melhor: 'baixo' },
  { id: 'defesa_corrida', nome: 'Defesa de corrida', melhor: 'baixo' },
]

function sinal(v) {
  return (v > 0 ? '+' : '') + fmt(v)
}

function maiorDesequilibrio(numeros, casa, fora) {
  // Compara a posição de cada ataque com a posição da defesa que ele vai enfrentar.
  const confrontos = [
    { tipo: 'passe', atq: casa, def: fora, a: numeros.casa, d: numeros.fora },
    { tipo: 'corrida', atq: casa, def: fora, a: numeros.casa, d: numeros.fora },
    { tipo: 'passe', atq: fora, def: casa, a: numeros.fora, d: numeros.casa },
    { tipo: 'corrida', atq: fora, def: casa, a: numeros.fora, d: numeros.casa },
  ].map((c) => {
    const pa = c.a[`ataque_${c.tipo}`].posicao
    const pd = c.d[`defesa_${c.tipo}`].posicao
    return { ...c, pa, pd, saldo: pd - pa }
  })
  return confrontos.sort((x, y) => Math.abs(y.saldo) - Math.abs(x.saldo))[0]
}

function OQueOModeloVe({ numeros, segunda, casa, fora }) {
  if (!numeros) return null
  const gap = maiorDesequilibrio(numeros, casa, fora)
  const tipoNome = gap.tipo === 'passe' ? 'passe' : 'corrida'

  return (
    <section className="analise-secao">
      <h2>Os confrontos de ataque contra defesa</h2>
      <p className="analise-intro">
        Esta é uma segunda leitura, feita com o EPA por jogada de cada ataque e de cada defesa, que mede quantos pontos,
        em média, uma jogada acrescenta ao placar esperado. Ela serve para entender o jogo; na aba Desempenho do modelo
        está o teste de quanto ela acrescenta à previsão.
        {segunda !== null && segunda !== undefined
          ? ` Um modelo só de confrontos e lesões, sem a linha de aposta, via ${segunda >= 0.5 ? nomeDoTime(casa) : nomeDoTime(fora)} com ${Math.round(Math.max(segunda, 1 - segunda) * 100)}%.`
          : ''} Ataque bom tem número alto. Defesa boa tem número
        baixo, porque deixa o adversário render menos.
      </p>

      <table className="visto-tabela">
        <thead>
          <tr>
            <th scope="col">EPA por jogada</th>
            <th scope="col">{nomeDoTime(casa)}</th>
            <th scope="col">{nomeDoTime(fora)}</th>
          </tr>
        </thead>
        <tbody>
          {LINHAS.map((l) => {
            const a = numeros.casa[l.id]
            const b = numeros.fora[l.id]
            const casaMelhor = a.posicao < b.posicao
            const foraMelhor = b.posicao < a.posicao
            return (
              <tr key={l.id}>
                <th scope="row">
                  {l.nome}
                  <span className="visto-dica">{l.melhor === 'alto' ? 'quanto maior, melhor' : 'quanto menor, melhor'}</span>
                </th>
                <td className={'num' + (casaMelhor ? ' visto-melhor' : '')}>
                  {sinal(a.valor)} <span className="visto-pos">{a.posicao}º de 32</span>
                  {a.recente !== null && a.recente !== undefined && (
                    <span className="visto-pos visto-recente">últimos 4 jogos: {sinal(a.recente)}</span>
                  )}
                </td>
                <td className={'num' + (foraMelhor ? ' visto-melhor' : '')}>
                  {sinal(b.valor)} <span className="visto-pos">{b.posicao}º de 32</span>
                  {b.recente !== null && b.recente !== undefined && (
                    <span className="visto-pos visto-recente">últimos 4 jogos: {sinal(b.recente)}</span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <p className="visto-resumo">
        O confronto mais desigual é o {tipoNome} do {nomeDoTime(gap.atq)}: o ataque é o {gap.pa}º da liga e vai
        enfrentar a defesa de {tipoNome} do {nomeDoTime(gap.def)}, que é a {gap.pd}ª.{' '}
        {gap.saldo > 0
          ? `Isso favorece o ${nomeDoTime(gap.atq)}.`
          : gap.saldo < 0
            ? `Isso favorece o ${nomeDoTime(gap.def)}.`
            : 'Os dois lados se equivalem.'}
      </p>
      <p className="analise-nota">
        O número principal é a média da temporada atual. No começo do ano, a temporada anterior entra como ponto de
        partida. A linha dos últimos 4 jogos mostra a fase recente, mas nenhum dos modelos a usa: em testes com
        temporadas anteriores, dar mais peso aos jogos recentes não melhorou as previsões.
      </p>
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
                  {typeof i.confianca === 'number' ? `, confiança ${Math.round(i.confianca * 100)}%` : ''}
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

export default function Analise({ previsao, numeros, segunda, perfis, casa, fora, passado = false, mostrarPerfis = true }) {
  return (
    <>
      {previsao.pontos ? (
        <ComoChegou previsao={previsao} casa={casa} fora={fora} passado={passado} />
      ) : (
        <p className="aviso-erro">
          Os dados desta página estão incompletos e não trazem a explicação da porcentagem. Atualize a página em alguns
          minutos.
        </p>
      )}
      <OQueOModeloVe numeros={numeros} segunda={segunda} casa={casa} fora={fora} />
      {mostrarPerfis && (
      <section className="analise-secao">
        <h2>Forças e fraquezas</h2>
        <p className="analise-intro">
          A posição é o ranking do time entre os 32 em cada situação, usando o EPA por jogada. O 1º é o melhor da liga.
          O EPA já desconta a qualidade dos adversários e é puxado para a média nos times com poucas jogadas, porque
          numa situação específica uma temporada tem pouca amostra. Só aparece como força ou fraqueza o que tem pelo
          menos 75% de confiança de não ser sorte da amostra; veja na aba Desempenho do modelo o quanto isso se repete.
        </p>
        {perfis ? (
          <div className="perfis">
            <Perfil time={casa} perfil={perfis.perfis[casa]} />
            <Perfil time={fora} perfil={perfis.perfis[fora]} />
          </div>
        ) : (
          <p className="aviso-erro">
            Não consegui carregar as forças e fraquezas agora. Atualize a página ou tente de novo em alguns minutos.
          </p>
        )}
      </section>
      )}
    </>
  )
}
