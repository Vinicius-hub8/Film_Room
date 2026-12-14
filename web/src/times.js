// Nome e cor principal de cada time (cores aproximadas, só para identificar visualmente).
export const TIMES = {
  ARI: { nome: 'Arizona Cardinals', cor: '#97233f' },
  ATL: { nome: 'Atlanta Falcons', cor: '#a71930' },
  BAL: { nome: 'Baltimore Ravens', cor: '#241773' },
  BUF: { nome: 'Buffalo Bills', cor: '#00338d' },
  CAR: { nome: 'Carolina Panthers', cor: '#0085ca' },
  CHI: { nome: 'Chicago Bears', cor: '#0b162a' },
  CIN: { nome: 'Cincinnati Bengals', cor: '#fb4f14' },
  CLE: { nome: 'Cleveland Browns', cor: '#311d00' },
  DAL: { nome: 'Dallas Cowboys', cor: '#003594' },
  DEN: { nome: 'Denver Broncos', cor: '#fb4f14' },
  DET: { nome: 'Detroit Lions', cor: '#0076b6' },
  GB: { nome: 'Green Bay Packers', cor: '#203731' },
  HOU: { nome: 'Houston Texans', cor: '#03202f' },
  IND: { nome: 'Indianapolis Colts', cor: '#002c5f' },
  JAX: { nome: 'Jacksonville Jaguars', cor: '#006778' },
  KC: { nome: 'Kansas City Chiefs', cor: '#e31837' },
  LA: { nome: 'Los Angeles Rams', cor: '#003594' },
  LAC: { nome: 'Los Angeles Chargers', cor: '#0080c6' },
  LV: { nome: 'Las Vegas Raiders', cor: '#121212' },
  MIA: { nome: 'Miami Dolphins', cor: '#008e97' },
  MIN: { nome: 'Minnesota Vikings', cor: '#4f2683' },
  NE: { nome: 'New England Patriots', cor: '#002244' },
  NO: { nome: 'New Orleans Saints', cor: '#d3bc8d' },
  NYG: { nome: 'New York Giants', cor: '#0b2265' },
  NYJ: { nome: 'New York Jets', cor: '#125740' },
  PHI: { nome: 'Philadelphia Eagles', cor: '#004c54' },
  PIT: { nome: 'Pittsburgh Steelers', cor: '#ffb612' },
  SEA: { nome: 'Seattle Seahawks', cor: '#002244' },
  SF: { nome: 'San Francisco 49ers', cor: '#aa0000' },
  TB: { nome: 'Tampa Bay Buccaneers', cor: '#d50a0a' },
  TEN: { nome: 'Tennessee Titans', cor: '#0c2340' },
  WAS: { nome: 'Washington Commanders', cor: '#5a1414' },
}

export function nomeDoTime(sigla) {
  return TIMES[sigla] ? TIMES[sigla].nome : sigla
}

// ---- Cores que se enxergam nos dois temas -------------------------------------------------------
// Muitas cores oficiais são quase pretas (SEA, NE, CLE...) e somem sobre o fundo escuro, e outras são
// claras demais (NO, PIT) para o fundo branco. corDoTime devolve a cor do time com a luminosidade
// ajustada, mantendo o tom, para dar pelo menos 3:1 de contraste (mínimo da WCAG para elementos
// gráficos) contra os dois fundos do site.
export const FUNDO_CLARO = '#ffffff'
export const FUNDO_ESCURO = '#17212e'
const CONTRASTE_MINIMO = 3.05 // folga sobre os 3:1

function linear(c) {
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function paraRgb(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
}

export function luminancia(hex) {
  const [r, g, b] = paraRgb(hex).map(linear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contraste(a, b) {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x)
  return (claro + 0.05) / (escuro + 0.05)
}

function hslParaHex(h, s, l) {
  const k = (n) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return '#' + [f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
}

function hexParaHsl(hex) {
  const [r, g, b] = paraRgb(hex)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return [0, 0, l]
  const s = d / (1 - Math.abs(2 * l - 1))
  let h
  if (max === r) h = ((g - b) / d) % 6
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return [(h * 60 + 360) % 360, s, l]
}

const cache = new Map()

// Clareia (ou escurece) a cor, mantendo tom e saturação, até contrastar com os dois fundos.
export function corVisivel(hex) {
  if (cache.has(hex)) return cache.get(hex)
  const ok = (c) => contraste(c, FUNDO_CLARO) >= CONTRASTE_MINIMO && contraste(c, FUNDO_ESCURO) >= CONTRASTE_MINIMO
  let resultado = hex
  if (!ok(hex)) {
    const [h, s, l] = hexParaHsl(hex)
    const clarear = contraste(hex, FUNDO_ESCURO) < CONTRASTE_MINIMO // senão é clara demais para o fundo branco
    let baixo = clarear ? l : 0
    let alto = clarear ? 1 : l
    for (let i = 0; i < 24; i++) {
      const meio = (baixo + alto) / 2
      const aceita = clarear
        ? contraste(hslParaHex(h, s, meio), FUNDO_ESCURO) >= CONTRASTE_MINIMO
        : contraste(hslParaHex(h, s, meio), FUNDO_CLARO) >= CONTRASTE_MINIMO
      if (clarear) {
        if (aceita) alto = meio
        else baixo = meio
      } else if (aceita) baixo = meio
      else alto = meio
    }
    resultado = hslParaHex(h, s, clarear ? alto : baixo)
  }
  cache.set(hex, resultado)
  return resultado
}

export function corDoTime(sigla) {
  return corVisivel(TIMES[sigla] ? TIMES[sigla].cor : '#334155')
}
