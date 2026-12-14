import { useSyncExternalStore } from 'react'

// Navegação pela parte # da URL, que funciona no GitHub Pages sem servidor:
//   #/jogos?t=2024&s=5&j=2024_05_SEA_SF   jogos (temporada, semana, jogo aberto)
//   #/comparar?casa=SEA&fora=SF           comparar times
//   #/desempenho
// Assim dá para compartilhar o link de um jogo e o botão "voltar" do navegador funciona.
//
// Cada página que o app cria no histórico guarda { idx, de }: idx conta quantas páginas o app criou até ali
// (0 = a página em que a pessoa entrou) e de diz de que tela ela veio, quando isso importa para o botão Voltar.

const TELAS = ['jogos', 'comparar', 'desempenho']
const ouvintes = new Set()

function avisar() {
  ouvintes.forEach((aviso) => aviso())
}

function assinar(aviso) {
  ouvintes.add(aviso)
  window.addEventListener('hashchange', aviso)
  window.addEventListener('popstate', aviso)
  return () => {
    ouvintes.delete(aviso)
    window.removeEventListener('hashchange', aviso)
    window.removeEventListener('popstate', aviso)
  }
}

function hashAtual() {
  return window.location.hash
}

function estadoAtual() {
  const e = window.history.state
  return e && typeof e.idx === 'number' ? e : { idx: 0, de: null }
}

export function lerRota(hash) {
  const [caminho, consulta = ''] = hash.replace(/^#\/?/, '').split('?')
  return {
    tela: TELAS.includes(caminho) ? caminho : 'jogos',
    params: new URLSearchParams(consulta),
  }
}

// Devolve a rota atual e, para o botão Voltar: se há uma página anterior criada pelo app (podeVoltar)
// e de que tela ela veio (de).
export function useRota() {
  const rota = lerRota(useSyncExternalStore(assinar, hashAtual))
  const estado = estadoAtual()
  return { ...rota, podeVoltar: estado.idx > 0, de: estado.de }
}

// substituir=true troca a página atual no histórico (para ajustes finos, como mudar de semana);
// sem ele, cria uma página nova e o "voltar" do navegador volta para a anterior.
// de: a tela de onde a pessoa veio, para o botão Voltar poder dizer "Voltar para ..." (só nos saltos entre telas).
export function irPara(tela, params = {}, { substituir = false, de = null } = {}) {
  const consulta = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== null && v !== undefined && v !== ''),
  ).toString()
  const destino = `#/${tela}${consulta ? '?' + consulta : ''}`
  const atual = estadoAtual()
  if (substituir) {
    window.history.replaceState({ idx: atual.idx, de: atual.de }, '', destino)
  } else if (destino !== window.location.hash) {
    window.history.pushState({ idx: atual.idx + 1, de }, '', destino)
  }
  avisar()
}

// Volta uma página no histórico quando o app criou uma; se a pessoa entrou direto por um link, usa o plano B.
export function voltar(planoB) {
  if (estadoAtual().idx > 0) window.history.back()
  else planoB()
}
