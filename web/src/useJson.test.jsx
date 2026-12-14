import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import useJson from './useJson'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

function Mostrar({ url, opcoes }) {
  const { dados, erro } = useJson(url, opcoes)
  return <p>{erro ? 'erro' : dados ? JSON.stringify(dados) : 'carregando'}</p>
}

async function montar(elemento) {
  const div = document.createElement('div')
  document.body.appendChild(div)
  const raiz = createRoot(div)
  await act(async () => {
    raiz.render(elemento)
  })
  return { div, raiz }
}

function resposta(corpo, ok = true) {
  return { ok, json: async () => corpo }
}

describe('useJson', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('baixa uma vez e guarda: outra tela que pede o mesmo arquivo não baixa de novo', async () => {
    const buscar = vi.fn(async () => resposta({ v: 1 }))
    vi.stubGlobal('fetch', buscar)
    const a = await montar(<Mostrar url="/a.json" />)
    expect(a.div.textContent).toBe('{"v":1}')
    await act(async () => a.raiz.unmount())
    const b = await montar(<Mostrar url="/a.json" />)
    expect(b.div.textContent).toBe('{"v":1}')
    expect(buscar).toHaveBeenCalledTimes(1)
  })

  it('com ativo=false não baixa nada', async () => {
    const buscar = vi.fn(async () => resposta({ v: 1 }))
    vi.stubGlobal('fetch', buscar)
    const { div } = await montar(<Mostrar url="/adiado.json" opcoes={{ ativo: false }} />)
    expect(div.textContent).toBe('carregando')
    expect(buscar).not.toHaveBeenCalled()
  })

  it('mostra erro quando o arquivo não existe', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => resposta(null, false)))
    const { div } = await montar(<Mostrar url="/nao-existe.json" />)
    expect(div.textContent).toBe('erro')
  })

  it('atualiza sozinho no intervalo, sem usar a cópia guardada pelo navegador', async () => {
    vi.useFakeTimers()
    let versao = 1
    const buscar = vi.fn(async () => resposta({ v: versao }))
    vi.stubGlobal('fetch', buscar)
    const { div } = await montar(<Mostrar url="/ao-vivo.json" opcoes={{ atualizarACada: 1000 }} />)
    expect(div.textContent).toBe('{"v":1}')

    versao = 2
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(div.textContent).toBe('{"v":2}')
    expect(buscar).toHaveBeenLastCalledWith('ao-vivo.json', { cache: 'no-store' })
  })

  it('uma falha numa atualização em segundo plano não apaga o que já está na tela', async () => {
    vi.useFakeTimers()
    let falhar = false
    vi.stubGlobal('fetch', vi.fn(async () => (falhar ? resposta(null, false) : resposta({ v: 1 }))))
    const { div } = await montar(<Mostrar url="/estavel.json" opcoes={{ atualizarACada: 1000 }} />)
    falhar = true
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(div.textContent).toBe('{"v":1}')
  })
})
