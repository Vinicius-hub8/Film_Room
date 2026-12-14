import { beforeEach, describe, expect, it, vi } from 'vitest'
import { irPara, lerRota, voltar } from './rota'

describe('lerRota', () => {
  it('lê tela e parâmetros', () => {
    const { tela, params } = lerRota('#/jogos?t=2024&s=5&j=2024_05_SEA_SF')
    expect(tela).toBe('jogos')
    expect(params.get('t')).toBe('2024')
    expect(params.get('s')).toBe('5')
    expect(params.get('j')).toBe('2024_05_SEA_SF')
  })

  it('cai em "jogos" quando o endereço é vazio ou desconhecido', () => {
    expect(lerRota('').tela).toBe('jogos')
    expect(lerRota('#/nao-existe').tela).toBe('jogos')
  })

  it('reconhece as outras telas', () => {
    expect(lerRota('#/comparar?casa=SEA&fora=SF').params.get('fora')).toBe('SF')
    expect(lerRota('#/desempenho').tela).toBe('desempenho')
  })
})

describe('irPara', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '#')
  })

  it('escreve a tela e os parâmetros na URL, ignorando os vazios', () => {
    irPara('jogos', { t: null, s: 5, j: '' })
    expect(window.location.hash).toBe('#/jogos?s=5')
  })

  it('cria uma página no histórico por padrão e troca a atual com substituir', () => {
    const antes = window.history.length
    irPara('desempenho')
    expect(window.history.length).toBe(antes + 1)
    expect(window.history.state.idx).toBe(1)
    irPara('comparar', { casa: 'SEA', fora: 'SF' }, { substituir: true })
    expect(window.history.length).toBe(antes + 1)
    expect(window.history.state.idx).toBe(1)
    expect(window.location.hash).toBe('#/comparar?casa=SEA&fora=SF')
  })

  it('guarda de que tela a pessoa veio, para o botão Voltar', () => {
    irPara('jogos', { t: 2024 }, { de: 'desempenho' })
    expect(window.history.state.de).toBe('desempenho')
  })

  it('não cria página repetida quando o destino é o mesmo', () => {
    irPara('jogos')
    const n = window.history.length
    irPara('jogos')
    expect(window.history.length).toBe(n)
  })
})

describe('voltar', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '#')
    vi.restoreAllMocks()
  })

  it('sem página anterior criada pelo app, usa o plano B (entrou direto por um link)', () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    const planoB = vi.fn()
    voltar(planoB)
    expect(planoB).toHaveBeenCalledOnce()
    expect(back).not.toHaveBeenCalled()
  })

  it('com página anterior criada pelo app, volta no histórico', () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    const planoB = vi.fn()
    irPara('jogos', { j: 'x' })
    voltar(planoB)
    expect(back).toHaveBeenCalledOnce()
    expect(planoB).not.toHaveBeenCalled()
  })
})
