import { describe, expect, it } from 'vitest'
import { FUNDO_CLARO, FUNDO_ESCURO, TIMES, contraste, corDoTime, corVisivel } from './times'

describe('cores dos times', () => {
  it('toda cor de time contrasta pelo menos 3:1 com o fundo claro e com o escuro', () => {
    const falhas = Object.keys(TIMES).filter(
      (sigla) => contraste(corDoTime(sigla), FUNDO_CLARO) < 3 || contraste(corDoTime(sigla), FUNDO_ESCURO) < 3,
    )
    expect(falhas).toEqual([])
  })

  it('não mexe em cor que já se enxerga nos dois temas', () => {
    expect(corVisivel('#fb4f14')).toBe('#fb4f14') // laranja do CIN e do DEN
  })

  it('mantém o tom: um azul-marinho continua azul depois de clareado', () => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(corDoTime('SEA').slice(i, i + 2), 16))
    expect(b).toBeGreaterThan(r)
    expect(b).toBeGreaterThan(g)
  })

  it('sigla desconhecida devolve uma cor neutra que também se enxerga', () => {
    expect(contraste(corDoTime('XXX'), FUNDO_ESCURO)).toBeGreaterThanOrEqual(3)
  })
})
