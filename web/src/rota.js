import { useSyncExternalStore } from 'react'

// Navegação pela parte # da URL, que funciona no GitHub Pages sem servidor:
//   #/jogos?t=2024&s=5&j=2024_05_SEA_SF   jogos (temporada, semana, jogo aberto)
//   #/comparar?casa=SEA&fora=SF           comparar times
//   #/desempenho
// Assim dá para compartilhar o link de um jogo e o botão "voltar" do navegador funciona.

const TELAS = ['jogos', 'comparar', 'desempenho']
const ouvintes = new Set()

function assinar(aviso) {
  ouvintes.add(aviso)
  window.addEventListener('hashchange', aviso)
  return () => {
    ouvintes.delete(aviso)
    window.removeEventListener('hashchange', aviso)
  }
}

function hashAtual() {
  return window.location.hash
}

export function lerRota(hash) {
  const [caminho, consulta = ''] = hash.replace(/^#\/?/, '').split('?')
  return {
    tela: TELAS.includes(caminho) ? caminho : 'jogos',
    params: new URLSearchParams(consulta),
  }
}

export function useRota() {
  return lerRota(useSyncExternalStore(assinar, hashAtual))
}

// substituir=true troca a página atual no histórico (para ajustes finos, como mudar de semana);
// sem ele, cria uma entrada nova e o "voltar" do navegador volta para a anterior.
export function irPara(tela, params = {}, { substituir = false } = {}) {
  const consulta = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== null && v !== undefined && v !== ''),
  ).toString()
  const destino = `#/${tela}${consulta ? '?' + consulta : ''}`
  if (substituir) {
    window.history.replaceState(null, '', destino)
    ouvintes.forEach((aviso) => aviso())
  } else {
    window.location.hash = destino
  }
}
