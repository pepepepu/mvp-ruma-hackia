import { useContext } from 'react'
import type { ParameterValues } from '../api/types'
import { Ctx } from './context'

export function useRuma() {
  const v = useContext(Ctx)
  if (!v) throw Error('useRuma precisa estar dentro de <RumaProvider>')
  return v
}

/**
 * Parâmetros da fila, para componentes que só aparecem depois da carga inicial
 * (os parâmetros chegam junto com o resumo, antes de as telas mostrarem dados).
 */
export function useParams(): ParameterValues {
  const { params } = useRuma()
  if (!params) throw Error('Parâmetros ainda não carregados')
  return params
}
