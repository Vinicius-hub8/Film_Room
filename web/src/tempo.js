import { useEffect, useState } from 'react'

const FUSO = 'America/Sao_Paulo'

// "14/12 às 06:05", no horário de Brasília. Devolve null se a data for inválida.
export function formatarAtualizacao(iso) {
  const data = new Date(iso)
  if (Number.isNaN(data.getTime())) return null
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('pt-BR', {
      timeZone: FUSO,
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(data)
      .map((x) => [x.type, x.value]),
  )
  return `${p.day}/${p.month} às ${p.hour}:${p.minute}`
}

// "agora há pouco", "há 5 min", "há 3 h", "há 2 dias"
export function haQuanto(iso, agora = Date.now()) {
  const minutos = Math.floor((agora - new Date(iso).getTime()) / 60000)
  if (minutos < 2) return 'agora há pouco'
  if (minutos < 60) return `há ${minutos} min`
  const horas = Math.floor(minutos / 60)
  if (horas < 48) return `há ${horas} h`
  return `há ${Math.floor(horas / 24)} dias`
}

// True se os dados têm mais de limiteHoras: sinal de que a atualização automática pode ter parado.
export function desatualizado(iso, agora = Date.now(), limiteHoras = 48) {
  return (agora - new Date(iso).getTime()) / 3600000 > limiteHoras
}

// A hora de agora, atualizada a cada minuto, para os textos "há X min" não ficarem parados.
export function useAgora(intervalo = 60000) {
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), intervalo)
    return () => clearInterval(id)
  }, [intervalo])
  return agora
}
