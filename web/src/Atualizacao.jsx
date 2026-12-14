import { desatualizado, formatarAtualizacao, haQuanto } from './tempo'

// Faixa de aviso no alto da página quando os dados estão velhos demais.
export function AvisoDesatualizado({ status, agora }) {
  if (!status || !desatualizado(status.atualizado_em, agora)) return null
  return (
    <p className="aviso-erro" role="alert">
      Os dados não são atualizados desde {formatarAtualizacao(status.atualizado_em)}. A atualização automática pode
      ter parado, então o que aparece aqui pode estar desatualizado.
    </p>
  )
}

// Rodapé com a data da última atualização e o botão para buscar os dados de novo.
export function RodapeAtualizacao({ status, agora, atualizando, onAtualizar }) {
  const quando = status ? formatarAtualizacao(status.atualizado_em) : null
  return (
    <footer className="rodape">
      {quando && (
        <p>
          Dados atualizados em {quando} ({haQuanto(status.atualizado_em, agora)}), horário de Brasília. A página busca
          dados novos sozinha a cada 5 minutos.
          {status.falhas && status.falhas.length > 0
            ? ' Na última atualização algumas partes falharam e continuam na versão anterior.'
            : ''}
        </p>
      )}
      <button type="button" className="link-botao" disabled={atualizando} onClick={onAtualizar}>
        {atualizando ? 'Atualizando...' : 'Atualizar agora'}
      </button>
    </footer>
  )
}

// Silhueta dos jogos enquanto o arquivo carrega (no lugar de só o texto "Carregando").
export function EsqueletoJogos() {
  return (
    <div className="esqueleto" role="status" aria-label="Carregando os jogos">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="esqueleto-linha" />
      ))}
    </div>
  )
}
