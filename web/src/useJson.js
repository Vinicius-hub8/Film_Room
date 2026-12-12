import { useEffect, useState } from 'react'

// Carrega um arquivo JSON da pasta public e devolve { dados, erro }.
export default function useJson(url) {
  const [estado, setEstado] = useState({ dados: null, erro: false })

  useEffect(() => {
    let ativo = true
    setEstado({ dados: null, erro: false })
    const caminho = url.startsWith('/') ? url.slice(1) : url
    fetch(caminho)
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
