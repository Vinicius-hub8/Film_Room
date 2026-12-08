// Escala de cor do EPA e utilidades compartilhadas.
// Vai de laranja (rende pouco) a verde (rende muito), passando por um tom areia no zero.
const RUIM = [217, 85, 43]
const NEUTRO = [233, 226, 200]
const BOM = [31, 138, 112]
const LIMITE = 0.7 // EPA a partir do qual a cor já está na cor cheia

function mistura(a, b, t) {
  return a.map((v, i) => Math.round(v + (b[i] - v) * t))
}

function paraHex(rgb) {
  return '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('')
}

export function corDoEpa(epa) {
  if (epa === null || epa === undefined) return '#c5ccd3'
  const t = Math.max(-1, Math.min(1, epa / LIMITE))
  return paraHex(t < 0 ? mistura(NEUTRO, RUIM, -t) : mistura(NEUTRO, BOM, t))
}

// Escolhe texto claro ou escuro conforme o fundo, para manter a leitura.
export function corTexto(hex) {
  const n = parseInt(hex.slice(1), 16)
  const r = n >> 16
  const g = (n >> 8) & 255
  const b = n & 255
  const luminancia = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  return luminancia > 0.6 ? '#101c2b' : '#ffffff'
}

export function fmt(n) {
  return n === null || n === undefined ? '-' : n.toFixed(2).replace('.', ',')
}
