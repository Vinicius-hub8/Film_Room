import { useCallback, useEffect, useRef, useState } from 'react'

// Guarda o que já foi baixado nesta visita: trocar de aba ou de time não baixa o mesmo arquivo de novo.
const cache = new Map()

function baixar(url, semCache) {
  const caminho = url.startsWith('/') ? url.slice(1) : url
  // semCache pede o arquivo de novo ao servidor, sem aproveitar a cópia guardada pelo navegador
  return fetch(caminho, semCache ? { cache: 'no-store' } : undefined).then((r) => {
    if (!r.ok) throw new Error('arquivo não encontrado')
    return r.json()
  })
}

// Carrega um arquivo JSON da pasta public e devolve { dados, erro, recarregar }.
//   ativo: false adia o download (para arquivos grandes que só algumas telas usam)
//   atualizarACada: em milissegundos; enquanto a aba está visível, busca o arquivo de novo nesse intervalo
//   e atualiza a tela se ele mudou, sem o usuário precisar recarregar a página
export default function useJson(url, { ativo = true, atualizarACada = 0 } = {}) {
  const [resposta, setResposta] = useState({ url: null, erro: false })
  const [, setVersao] = useState(0)
  const ultimaBusca = useRef(0)

  const recarregar = useCallback(() => {
    ultimaBusca.current = Date.now()
    return baixar(url, true)
      .then((dados) => {
        if (JSON.stringify(dados) !== JSON.stringify(cache.get(url))) {
          cache.set(url, dados)
          setVersao((v) => v + 1)
        }
      })
      .catch(() => {}) // numa atualização em segundo plano, falhar de vez em quando não é motivo para avisar
  }, [url])

  useEffect(() => {
    if (!ativo || cache.has(url)) return
    let vivo = true
    ultimaBusca.current = Date.now()
    baixar(url, false)
      .then((dados) => {
        cache.set(url, dados)
        if (vivo) setResposta({ url, erro: false })
      })
      .catch(() => vivo && setResposta({ url, erro: true }))
    return () => {
      vivo = false
    }
  }, [url, ativo])

  useEffect(() => {
    if (!ativo || !atualizarACada) return
    const tentar = () => {
      const vencido = Date.now() - ultimaBusca.current >= atualizarACada * 0.9
      if (document.visibilityState === 'visible' && cache.has(url) && vencido) recarregar()
    }
    const id = setInterval(tentar, atualizarACada)
    document.addEventListener('visibilitychange', tentar) // ao voltar para a aba, já atualiza se estiver velho
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tentar)
    }
  }, [url, ativo, atualizarACada, recarregar])

  if (cache.has(url)) return { dados: cache.get(url), erro: false, recarregar }
  if (ativo && resposta.url === url) return { dados: null, erro: resposta.erro, recarregar }
  return { dados: null, erro: false, recarregar }
}
