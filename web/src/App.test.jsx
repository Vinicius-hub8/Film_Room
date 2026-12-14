import { readFileSync } from 'node:fs'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'

// O app inteiro rodando de verdade (jsdom), lendo os mesmos JSON que o site publica.
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const chamadas = []

// (caminho montado em tempo de execução: o Vite reescreveria um URL literal como se fosse um recurso do site)
const arquivoDaPublic = (nome) => new URL('../public/' + nome, import.meta.url)

// substituicoes: arquivos que o teste quer controlar (o status real muda todo dia, pois o bot o reescreve)
function servirArquivosDaPublic(substituicoes = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (caminho) => {
      chamadas.push(caminho)
      if (caminho in substituicoes) return { ok: true, json: async () => substituicoes[caminho] }
      try {
        const corpo = JSON.parse(readFileSync(arquivoDaPublic(caminho), 'utf8'))
        return { ok: true, json: async () => corpo }
      } catch {
        return { ok: false, json: async () => null }
      }
    }),
  )
}

async function esperar(ms = 50) {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms))
  })
}

async function abrirApp(hashInicial = '') {
  window.history.replaceState(null, '', '#' + hashInicial)
  document.body.innerHTML = '<div id="raiz"></div>'
  const raiz = createRoot(document.getElementById('raiz'))
  await act(async () => {
    raiz.render(<App />)
  })
  await esperar(100)
  return raiz
}

const botaoComTexto = (texto) => [...document.querySelectorAll('button')].find((b) => b.textContent.includes(texto))

describe('App', () => {
  beforeEach(() => {
    chamadas.length = 0
    window.scrollTo = () => {}
    window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
    servirArquivosDaPublic()
  })

  it('mostra os jogos da semana e a data da última atualização', async () => {
    await abrirApp()
    expect(document.querySelectorAll('button.jogo').length).toBeGreaterThan(0)
    expect(document.querySelector('.rodape').textContent).toContain('Dados atualizados em')
    expect(botaoComTexto('Atualizar agora')).toBeTruthy()
    expect(document.title).toBe('Jogos da semana - Film Room')
  })

  it('não baixa os arquivos grandes (perfis e rotas) enquanto só mostra a lista de jogos', async () => {
    await abrirApp()
    expect(chamadas).not.toContain('perfis.json')
    expect(chamadas).not.toContain('rotas.json')
  })

  it('abre um jogo, mostra o Voltar no alto e no fim, e o Voltar leva de volta à lista', async () => {
    await abrirApp()
    const primeiro = document.querySelector('button.jogo')
    await act(async () => primeiro.click())
    await esperar(100)

    expect(window.location.hash).toContain('j=')
    const voltares = [...document.querySelectorAll('button.voltar')]
    expect(voltares).toHaveLength(2)
    expect(voltares[0].textContent).toContain('Voltar para a semana')
    expect(document.querySelector('.voltar-barra:not(.voltar-barra-fundo)')).toBeTruthy()
    expect(document.title).toMatch(/ em .* - Film Room$/)
    expect(chamadas).toContain('perfis.json') // agora sim, porque um jogo foi aberto

    await act(async () => voltares[1].click()) // o botão do fim da página também funciona
    await esperar(100)
    expect(window.location.hash).not.toContain('j=')
    expect(document.querySelectorAll('button.jogo').length).toBeGreaterThan(0)
  })

  it('num link direto para um jogo, o Voltar leva à lista da semana (não sai do site)', async () => {
    const semanas = JSON.parse(readFileSync(arquivoDaPublic('semanas.json'), 'utf8'))
    const jogo = semanas.jogos.find((j) => j.semana === 5)
    await abrirApp(`/jogos?s=5&j=${jogo.id}`)
    expect(document.querySelectorAll('button.voltar')).toHaveLength(2)
    await act(async () => document.querySelector('button.voltar').click())
    await esperar(100)
    expect(window.location.hash).toBe('#/jogos?s=5')
    expect(document.querySelectorAll('button.jogo').length).toBeGreaterThan(0)
  })

  it('vindo da aba Desempenho, a lista de uma temporada passada oferece Voltar para o desempenho', async () => {
    await abrirApp('/desempenho')
    const ver = [...document.querySelectorAll('button.link-botao')].find((b) => b.textContent.trim() !== 'Atualizar agora')
    expect(ver).toBeTruthy()
    await act(async () => ver.click())
    await esperar(150)
    const voltarAoDesempenho = botaoComTexto('Voltar para o desempenho do modelo')
    expect(voltarAoDesempenho).toBeTruthy()
    await act(async () => voltarAoDesempenho.click())
    await esperar(100)
    expect(window.location.hash).toBe('#/desempenho')
  })

  it('avisa quando os dados estão velhos demais (a atualização automática pode ter parado)', async () => {
    servirArquivosDaPublic({
      'ultima-atualizacao.json': { atualizado_em: '2026-12-14T09:00:00Z', temporada: 2026, modo: 'completo', falhas: [] },
    })
    vi.setSystemTime(new Date('2026-12-20T12:00:00Z')) // 6 dias depois da última atualização
    await abrirApp()
    expect(document.querySelector('[role="alert"]').textContent).toContain('A atualização automática pode')
    vi.useRealTimers()
  })
})
