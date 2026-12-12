import useJson from './useJson'
import Placar from './Placar'
import Analise from './Analise'
import AtaqueDoTime from './AtaqueDoTime'

export default function Comparar({ perfis, rotas, casa, fora, onMudar }) {
  const previsoes = useJson('/previsoes.json')
  const dados = previsoes.dados
  const previsao = dados ? dados.previsoes[`${casa}_${fora}`] : null
  const numeros = dados && dados.numeros ? { casa: dados.numeros[casa], fora: dados.numeros[fora] } : null

  return (
    <div className="conteudo">
      {previsoes.erro && (
        <p className="aviso-erro">
          Não consegui carregar as previsões agora. Atualize a página ou tente de novo em alguns minutos.
        </p>
      )}
      {!dados && !previsoes.erro && <p className="aviso-carregando">Carregando as previsões...</p>}

      {dados && (
        <>
          <p className="semana-intro">
            Escolha dois times quaisquer para ver como o modelo os enfrentaria hoje, sem linha de aposta, com os dados da temporada{' '}
            {dados.temporada}.
          </p>
          <Placar
            previsao={previsao}
            casa={casa}
            fora={fora}
            times={dados.times}
            onCasa={(novo) => onMudar(novo, fora)}
            onFora={(novo) => onMudar(casa, novo)}
          />
          <Analise previsao={previsao} numeros={numeros} perfis={perfis.dados} casa={casa} fora={fora} />
          <AtaqueDoTime key={casa + fora} casa={casa} fora={fora} rotas={rotas} />
        </>
      )}
    </div>
  )
}
