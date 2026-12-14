import Voltar from './Voltar'
import Placar from './Placar'
import Analise from './Analise'
import PosJogo from './PosJogo'
import Lesoes from './Lesoes'
import AtaqueDoTime from './AtaqueDoTime'

export default function JogoDetalhe({ jogo, perfis, rotas, onVoltar, historico = false }) {
  return (
    <div className="conteudo">
      <Voltar rotulo={`Voltar para a semana ${jogo.semana}`} onClick={onVoltar} />

      <Placar
        previsao={jogo.previsao}
        casa={jogo.casa}
        fora={jogo.fora}
        editavel={false}
        placar={jogo.placar}
        motivoSem={jogo.motivo_sem_previsao}
        neutro={Boolean(jogo.neutro)}
      />

      {jogo.finalizado && <PosJogo jogo={jogo} />}

      {jogo.previsao && (
        <Analise
          previsao={jogo.previsao}
          numeros={jogo.confrontos ? jogo.confrontos.numeros : null}
          segunda={jogo.confrontos ? jogo.confrontos.prob_casa : null}
          perfis={perfis.dados}
          casa={jogo.casa}
          fora={jogo.fora}
          passado={jogo.finalizado}
          mostrarPerfis={!historico}
        />
      )}

      {jogo.lesoes && <Lesoes lesoes={jogo.lesoes} casa={jogo.casa} fora={jogo.fora} finalizado={jogo.finalizado} />}

      {!historico && <AtaqueDoTime key={jogo.id} casa={jogo.casa} fora={jogo.fora} rotas={rotas} />}

      <Voltar aoFundo rotulo={`Voltar para a semana ${jogo.semana}`} onClick={onVoltar} />
    </div>
  )
}
