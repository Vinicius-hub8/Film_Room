import { useEffect, useState } from 'react'

// Guarda o que já foi baixado nesta visita: trocar de aba ou de time não baixa o mesmo arquivo de novo.
const cache = new Map()

// Carrega um arquivo JSON da pasta public e devolve { dados, erro }.
export default function useJson(url) {
  const [resposta, setResposta] = useState({ url: null, dados: null, erro: false })

  useEffect(() => {
    if (cache.has(url)) return
    let ativo = true
    const caminho = url.startsWith('/') ? url.slice(1) : url
    fetch(caminho)
      .then((r) => {
        if (!r.ok) throw new Error('arquivo não encontrado')
        return r.json()
      })
      .then((dados) => {
        cache.set(url, dados)
        if (ativo) setResposta({ url, dados, erro: false })
      })
      .catch(() => ativo && setResposta({ url, dados: null, erro: true }))
    return () => {
      ativo = false
    }
  }, [url])

  if (cache.has(url)) return { dados: cache.get(url), erro: false }
  if (resposta.url === url) return { dados: resposta.dados, erro: resposta.erro }
  return { dados: null, erro: false }
}
