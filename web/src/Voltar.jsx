// Botão de voltar. Na página de um jogo ele fica fixo no alto da tela (barra), para não sumir quando a pessoa
// desce pela análise, e é repetido no fim da página (aoFundo).
export default function Voltar({ rotulo, onClick, aoFundo = false }) {
  return (
    <div className={'voltar-barra' + (aoFundo ? ' voltar-barra-fundo' : '')}>
      <button type="button" className="voltar" onClick={onClick}>
        <span aria-hidden="true">←</span> {rotulo}
      </button>
    </div>
  )
}
