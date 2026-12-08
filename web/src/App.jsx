import { useEffect, useState } from 'react'
import './App.css'
import Placar from './Placar'
import Analise from './Analise'
import Zonas from './Zonas'
import Prancheta from './Prancheta'
import { corTexto } from './escala'
import { corDoTime, nomeDoTime } from './times'

// Carrega um arquivo JSON da pasta public e guarda o resultado ou o erro.
function useJson(url) {
  const [estado, setEstado] = useState({ dados: null, erro: false })

  useEffect(() => {
    let ativo = true
    setEstado({ dados: null, erro: false })
    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error('arquivo não encontrado')
        return r.json()
      })
      .then((dados) => ativo && setEstado({ dados, erro: false }))
      .catch(() => ativo && setEstado({ dados: null, erro: true }))
    return () => {
      ativo = false
    }
  }, [url])

  return estado
}

function EscolhaDoTime({ casa, fora, foco, onFoco }) {
  const opcoes = [
    { id: 'casa', sigla: casa },
    { id: 'fora', sigla: fora },
  ]
  return (
    <div className="escolha" role="group" aria-label="Time analisado">
      {opcoes.map((o) => {
        const ativo = foco === o.id
        const cor = corDoTime(o.sigla)
        return (
          <button
            key={o.id}
            type="button"
            className={'escolha-botao' + (ativo ? ' escolha-botao-ativo' : '')}
            style={ativo ? { background: cor, borderColor: cor, color: corTexto(cor) } : undefined}
            aria-pressed={ativo}
            onClick={() => onFoco(o.id)}
          >
            {nomeDoTime(o.sigla)}
          </button>
        )
      })}
    </div>
  )
}

function App() {
  const previsoes = useJson('/previsoes.json')
  const perfis = useJson('/perfis.json')
  const [casa, setCasa] = useState('SEA')
  const [fora, setFora] = useState('SF')
  const [foco, setFoco] = useState('casa')

  const timeFoco = foco === 'casa' ? casa : fora
  const zonas = useJson(`/zonas_${timeFoco}.json`)
  const dados = previsoes.dados

  return (
    <div className="app">
      <header className="topo">
        <h1>Film Room</h1>
        <p>
          Escolha um jogo da NFL e veja quem o modelo favorece, por quê, e onde cada ataque encontra espaço.
          {dados ? ` Dados da temporada ${dados.temporada}.` : ''}
        </p>
      </header>

      <main className="conteudo">
        {previsoes.erro && (
          <p className="aviso-erro">
            Não encontrei o arquivo previsoes.json. Gere com gerar_previsoes no notebook 04 e atualize a página.
          </p>
        )}
        {!dados && !previsoes.erro && <p className="aviso-carregando">Carregando as previsões...</p>}

        {dados && (
          <>
            <Placar dados={dados} casa={casa} fora={fora} onCasa={setCasa} onFora={setFora} />
            <Analise previsao={dados.previsoes[`${casa}_${fora}`]} perfis={perfis.dados} casa={casa} fora={fora} />

            <section className="secao">
              <div className="secao-topo">
                <h2>Como o {nomeDoTime(timeFoco)} ataca</h2>
                <EscolhaDoTime casa={casa} fora={fora} foco={foco} onFoco={setFoco} />
              </div>
              {zonas.erro && (
                <p className="aviso-erro">
                  Não encontrei zonas_{timeFoco}.json. Gere os arquivos de zonas no notebook 03 e atualize a página.
                </p>
              )}
              {zonas.dados && (
                <>
                  <h3 className="secao-sub">Onde os passes vão e quanto rendem</h3>
                  <Zonas key={timeFoco} zonas={zonas.dados.zonas} />
                  <h3 className="secao-sub">Prancheta de rotas e motions</h3>
                  <Prancheta key={timeFoco} zonas={zonas.dados.zonas} />
                </>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  )
}

export default App
