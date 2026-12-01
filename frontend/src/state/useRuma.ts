import { useContext } from 'react'
import { Ctx } from './context'

export function useRuma() {
  const v = useContext(Ctx)
  if (!v) throw Error('useRuma precisa estar dentro de <RumaProvider>')
  return v
}
