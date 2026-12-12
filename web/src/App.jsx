import { useEffect, useState } from 'react'
import './App.css'
import useJson from './useJson'
import { irPara, useRota } from './rota'
import Jogos from './Jogos'
import JogoDetalhe from './JogoDetalhe'
import Comparar from './Comparar'
import Desempenho from './Desempenho'

function temaSalvo() {
  try {
    const t = localStorage.getItem('tema')
    return t === 'claro' || t === 'escuro' ? t : null
  } catch {
    return null
  }
}

function BotaoTema() {
  // null = segue o tema do sistema
  const [escolha, setEscolha] = useState(temaSalvo)
  const sistemaEscuro = window.matchMedia('(prefers-color-scheme: dark)').matches
  const atual = escolha || (sistemaEscuro ? 'escuro' : 'claro')

  useEffect(() => {
    if (escolha) document.documentElement.dataset.tema = escolha
    else delete document.documentElement.dataset.tema
  }, [escolha])

  function alternar() {
    const novo = atual === 'escuro' ? 'claro' : 'escuro'
    setEscolha(novo)
    try {
      localStorage.setItem('tema', novo)
    } catch {
      // sem armazenamento disponível: o tema vale só nesta visita
    }
  }

  return (
    <button type="button" className="tema-botao" onClick={alternar} aria-pressed={atual === 'escuro'}>
      {atual === 'escuro' ? 'Tema claro' : 'Tema escuro'}
    </button>
  )
}

function App() {
  const { tela, params } = useRota()
  const desempenho = useJson('/desempenho.json')
  const atual = desempenho.dados ? desempenho.dados.temporada_atual : null

  // t ausente (ou igual à temporada atual) = temporada atual
  const anoDaUrl = params.get('t') ? Number(params.get('t')) : null
  const temporada = anoDaUrl && anoDaUrl !== atual ? anoDaUrl : null
  const semanaDaUrl = params.get('s') ? Number(params.get('s')) : null
  const jogoId = params.get('j')

  const semanas = useJson(temporada ? `/historico/semanas_${temporada}.json` : '/semanas.json')
  const perfis = useJson('/perfis.json')
  const rotas = useJson('/rotas.json')

  const abas = [
    { id: 'jogos', nome: 'Jogos da semana' },
    { id: 'comparar', nome: 'Comparar times' },
    { id: 'desempenho', nome: 'Desempenho do modelo' },
  ]

  const temporadas = desempenho.dados
    ? [atual, ...desempenho.dados.temporadas.filter((t) => !t.parcial).map((t) => t.temporada).reverse()]
    : []

  const jogoAberto = semanas.dados && jogoId ? semanas.dados.jogos.find((j) => j.id === jogoId) || null : null

  // Ao abrir ou fechar um jogo, volta ao topo da página
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [jogoId, tela])

  function paraTemporada(ano) {
    return ano === atual ? null : ano
  }

  function escolherTemporada(ano) {
    irPara('jogos', { t: paraTemporada(ano) })
  }

  function mudarSemana(semana) {
    irPara('jogos', { t: temporada, s: semana }, { substituir: true })
  }

  function abrirJogo(jogo) {
    irPara('jogos', { t: temporada, s: jogo.semana, j: jogo.id })
  }

  function fecharJogo() {
    irPara('jogos', { t: temporada, s: jogoAberto ? jogoAberto.semana : semanaDaUrl })
  }

  function mudarTimes(casa, fora) {
    irPara('comparar', { casa, fora }, { substituir: true })
  }

  return (
    <div className="app">
      <header className="topo">
        <div className="topo-linha">
          <h1>Film Room</h1>
          <BotaoTema />
        </div>
        <p>
          Previsões dos jogos da NFL com o porquê de cada uma, o que decidiu os jogos já disputados e onde cada ataque
          encontra espaço.
          {semanas.dados ? ` Temporada ${semanas.dados.temporada}.` : ''}
        </p>
        <nav className="nav" aria-label="Telas">
          {abas.map((a) => (
            <button
              key={a.id}
              type="button"
              className={'nav-botao' + (tela === a.id ? ' nav-botao-ativo' : '')}
              aria-pressed={tela === a.id}
              onClick={() => irPara(a.id)}
            >
              {a.nome}
            </button>
          ))}
        </nav>
      </header>

      <main>
        {tela === 'jogos' && (
          <>
            {semanas.erro && (
              <p className="aviso-erro">
                Não consegui carregar os jogos agora. Atualize a página ou tente de novo em alguns minutos.
              </p>
            )}
            {!semanas.dados && !semanas.erro && (
              <p className="aviso-carregando" role="status">
                Carregando os jogos...
              </p>
            )}
            {semanas.dados && jogoId && !jogoAberto && (
              <p className="aviso-erro">
                Não encontrei esse jogo nesta temporada.{' '}
                <button type="button" className="link-botao" onClick={fecharJogo}>
                  Ver os jogos da semana
                </button>
              </p>
            )}
            {semanas.dados && jogoAberto && (
              <JogoDetalhe
                jogo={jogoAberto}
                perfis={perfis}
                rotas={rotas}
                onVoltar={fecharJogo}
                historico={Boolean(semanas.dados.historico)}
              />
            )}
            {semanas.dados && !jogoId && (
              <Jogos
                key={semanas.dados.temporada}
                dados={semanas.dados}
                semana={semanaDaUrl}
                onSemana={mudarSemana}
                onAbrir={abrirJogo}
                temporadas={temporadas}
                onTemporada={escolherTemporada}
              />
            )}
          </>
        )}
        {tela === 'comparar' && (
          <Comparar
            perfis={perfis}
            rotas={rotas}
            casa={params.get('casa') || 'SEA'}
            fora={params.get('fora') || 'SF'}
            onMudar={mudarTimes}
          />
        )}
        {tela === 'desempenho' && (
          <>
            {desempenho.erro && (
              <p className="aviso-erro">
                Não consegui carregar o desempenho do modelo agora. Atualize a página ou tente de novo em alguns minutos.
              </p>
            )}
            {desempenho.dados && <Desempenho dados={desempenho.dados} onVerTemporada={escolherTemporada} />}
          </>
        )}
      </main>
    </div>
  )
}

export default App
