import { useContext } from 'react'
import { ToastCtx } from './context'

export function useToast() {
  const v = useContext(ToastCtx)
  if (!v) throw Error('useToast precisa estar dentro de <ToastProvider>')
  return v
}
