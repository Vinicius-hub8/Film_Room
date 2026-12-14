import { describe, expect, it } from 'vitest'
import { desatualizado, formatarAtualizacao, haQuanto } from './tempo'

describe('formatarAtualizacao', () => {
  it('mostra a data e a hora no horário de Brasília', () => {
    expect(formatarAtualizacao('2026-12-14T09:05:00Z')).toBe('14/12 às 06:05')
  })

  it('meia-noite aparece como 00:00, não 24:00', () => {
    expect(formatarAtualizacao('2026-12-14T03:00:00Z')).toBe('14/12 às 00:00')
  })

  it('data inválida devolve null', () => {
    expect(formatarAtualizacao('quando?')).toBeNull()
  })
})

describe('haQuanto', () => {
  const base = new Date('2026-12-14T09:00:00Z').getTime()
  const depois = (ms) => base + ms
  const min = 60 * 1000

  it('escolhe a unidade certa', () => {
    const iso = '2026-12-14T09:00:00Z'
    expect(haQuanto(iso, depois(30 * 1000))).toBe('agora há pouco')
    expect(haQuanto(iso, depois(5 * min))).toBe('há 5 min')
    expect(haQuanto(iso, depois(180 * min))).toBe('há 3 h')
    expect(haQuanto(iso, depois(50 * 60 * min))).toBe('há 2 dias')
  })
})

describe('desatualizado', () => {
  const iso = '2026-12-14T09:00:00Z'
  const base = new Date(iso).getTime()
  const hora = 3600 * 1000

  it('avisa só depois de 48 horas', () => {
    expect(desatualizado(iso, base + 47 * hora)).toBe(false)
    expect(desatualizado(iso, base + 49 * hora)).toBe(true)
  })
})
