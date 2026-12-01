import { useContext } from 'react'
import { Ctx } from './context'

export function useRuma() {
  const v = useContext(Ctx)
  if (!v) throw Error('useRuma precisa estar dentro de <RumaProvider>')
  return v
}

export function useLoadedRuma() {
  const v = useRuma()
  if (!v.base || !v.current || !v.period) throw Error('Nenhuma base carregada')
  return { ...v, base: v.base, current: v.current, period: v.period }
}
