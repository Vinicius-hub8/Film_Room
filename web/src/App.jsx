import { useEffect, useState } from 'react'
import './App.css'
import useJson from './useJson'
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
  const [tela, setTela] = useState('jogos')
  const [jogoAberto, setJogoAberto] = useState(null)
  const [temporada, setTemporada] = useState(null) // null = temporada atual
  const semanas = useJson(temporada ? `/historico/semanas_${temporada}.json` : '/semanas.json')
  const desempenho = useJson('/desempenho.json')
  const perfis = useJson('/perfis.json')
  const rotas = useJson('/rotas.json')

  const abas = [
    { id: 'jogos', nome: 'Jogos da semana' },
    { id: 'comparar', nome: 'Comparar times' },
    { id: 'desempenho', nome: 'Desempenho do modelo' },
  ]

  const atual = desempenho.dados ? desempenho.dados.temporada_atual : null
  const temporadas = desempenho.dados
    ? [atual, ...desempenho.dados.temporadas.filter((t) => !t.parcial).map((t) => t.temporada).reverse()]
    : []

  function escolherTemporada(ano) {
    setTemporada(ano === atual ? null : ano)
    setJogoAberto(null)
  }

  function verTemporada(ano) {
    escolherTemporada(ano)
    setTela('jogos')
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
              onClick={() => setTela(a.id)}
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
                Não encontrei o arquivo semanas.json. Gere com gerar_semanas no notebook e atualize a página.
              </p>
            )}
            {!semanas.dados && !semanas.erro && <p className="aviso-carregando">Carregando os jogos...</p>}
            {semanas.dados && jogoAberto && (
              <JogoDetalhe
                jogo={jogoAberto}
                perfis={perfis}
                rotas={rotas}
                onVoltar={() => setJogoAberto(null)}
                historico={Boolean(semanas.dados.historico)}
              />
            )}
            {semanas.dados && !jogoAberto && (
              <Jogos
                key={semanas.dados.temporada}
                dados={semanas.dados}
                onAbrir={setJogoAberto}
                temporadas={temporadas}
                onTemporada={escolherTemporada}
              />
            )}
          </>
        )}
        {tela === 'comparar' && <Comparar perfis={perfis} rotas={rotas} />}
        {tela === 'desempenho' && (
          <>
            {desempenho.erro && (
              <p className="aviso-erro">
                Não encontrei o arquivo desempenho.json. Rode o atualizar.py e atualize a página.
              </p>
            )}
            {desempenho.dados && <Desempenho dados={desempenho.dados} onVerTemporada={verTemporada} />}
          </>
        )}
      </main>
    </div>
  )
}

export default App
