import { useEffect, useState } from 'react'
import './App.css'
import useJson from './useJson'
import { irPara, useRota, voltar } from './rota'
import { useAgora } from './tempo'
import Voltar from './Voltar'
import { AvisoDesatualizado, EsqueletoJogos, RodapeAtualizacao } from './Atualizacao'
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

const CINCO_MINUTOS = 5 * 60 * 1000

const NOME_DA_TELA = {
  jogos: 'os jogos da semana',
  comparar: 'comparar times',
  desempenho: 'o desempenho do modelo',
}

function titulo(tela, jogo) {
  if (tela === 'comparar') return 'Comparar times - Film Room'
  if (tela === 'desempenho') return 'Desempenho do modelo - Film Room'
  if (jogo) return `${jogo.fora} em ${jogo.casa} - Film Room`
  return 'Jogos da semana - Film Room'
}

function App() {
  const { tela, params, podeVoltar, de } = useRota()
  const agora = useAgora()
  const [atualizando, setAtualizando] = useState(false)
  const status = useJson('/ultima-atualizacao.json', { atualizarACada: CINCO_MINUTOS })
  const desempenho = useJson('/desempenho.json')
  const atual = desempenho.dados ? desempenho.dados.temporada_atual : null

  // t ausente (ou igual à temporada atual) = temporada atual
  const anoDaUrl = params.get('t') ? Number(params.get('t')) : null
  const temporada = anoDaUrl && anoDaUrl !== atual ? anoDaUrl : null
  const semanaDaUrl = params.get('s') ? Number(params.get('s')) : null
  const jogoId = params.get('j')

  // Só a temporada em andamento muda, então só ela é buscada de novo sozinha
  const semanas = useJson(temporada ? `/historico/semanas_${temporada}.json` : '/semanas.json', {
    atualizarACada: temporada ? 0 : CINCO_MINUTOS,
  })
  // Arquivos grandes: só são baixados quando a pessoa abre um jogo da temporada atual ou compara times
  const precisaDeDetalhes = (Boolean(jogoId) && !temporada) || tela === 'comparar'
  const perfis = useJson('/perfis.json', { ativo: precisaDeDetalhes })
  const rotas = useJson('/rotas.json', { ativo: precisaDeDetalhes })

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

  useEffect(() => {
    document.title = titulo(tela, jogoAberto)
  }, [tela, jogoAberto])

  function paraTemporada(ano) {
    return ano === atual ? null : ano
  }

  function escolherTemporada(ano) {
    irPara('jogos', { t: paraTemporada(ano) })
  }

  // Vindo da aba Desempenho: o botão Voltar leva de volta para lá
  function verTemporadaDoDesempenho(ano) {
    irPara('jogos', { t: paraTemporada(ano) }, { de: 'desempenho' })
  }

  function mudarSemana(semana) {
    irPara('jogos', { t: temporada, s: semana }, { substituir: true })
  }

  function abrirJogo(jogo) {
    irPara('jogos', { t: temporada, s: jogo.semana, j: jogo.id })
  }

  function listaDaSemana() {
    irPara('jogos', { t: temporada, s: jogoAberto ? jogoAberto.semana : semanaDaUrl }, { substituir: true })
  }

  function voltarParaALista() {
    voltar(listaDaSemana)
  }

  function mudarTimes(casa, fora) {
    irPara('comparar', { casa, fora }, { substituir: true })
  }

  async function atualizarAgora() {
    setAtualizando(true)
    await Promise.all([semanas.recarregar(), status.recarregar()])
    setAtualizando(false)
  }

  const veioDeOutraTela = podeVoltar && de && de !== tela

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

      <AvisoDesatualizado status={status.dados} agora={agora} />

      <main>
        {veioDeOutraTela && !jogoId && (
          <Voltar rotulo={`Voltar para ${NOME_DA_TELA[de]}`} onClick={() => voltar(() => irPara(de))} />
        )}
        {tela === 'jogos' && (
          <>
            {semanas.erro && (
              <p className="aviso-erro">
                Não consegui carregar os jogos agora. Atualize a página ou tente de novo em alguns minutos.
              </p>
            )}
            {!semanas.dados && !semanas.erro && <EsqueletoJogos />}
            {semanas.dados && jogoId && !jogoAberto && (
              <p className="aviso-erro">
                Não encontrei esse jogo nesta temporada.{' '}
                <button type="button" className="link-botao" onClick={listaDaSemana}>
                  Ver os jogos da semana
                </button>
              </p>
            )}
            {semanas.dados && jogoAberto && (
              <JogoDetalhe
                jogo={jogoAberto}
                perfis={perfis}
                rotas={rotas}
                onVoltar={voltarParaALista}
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
            {desempenho.dados && <Desempenho dados={desempenho.dados} onVerTemporada={verTemporadaDoDesempenho} />}
          </>
        )}
      </main>

      <RodapeAtualizacao status={status.dados} agora={agora} atualizando={atualizando} onAtualizar={atualizarAgora} />
    </div>
  )
}

export default App
