import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { ToastCtx, type ToastApi, type ToastItem, type ToastKind } from './context'
import { Toaster } from './Toaster'

const DURATION: Record<ToastKind, number> = { success: 4200, info: 4800, warning: 6500, error: 8000 }

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const next = useRef(1)

  const dismiss = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), [])
  const show = useCallback((kind: ToastKind, title: string, description?: string, duration = DURATION[kind]) => {
    const id = next.current++
    setItems((list) => [...list.filter((t) => !(t.title === title && t.description === description)), { id, kind, title, description, duration }].slice(-4))
    return id
  }, [])

  const api = useMemo<ToastApi>(
    () => ({
      show,
      dismiss,
      success: (t, d) => show('success', t, d),
      error: (t, d) => show('error', t, d),
      warning: (t, d) => show('warning', t, d),
      info: (t, d) => show('info', t, d),
    }),
    [show, dismiss],
  )

  return (
    <ToastCtx.Provider value={api}>
      {children}
      <Toaster items={items} onDismiss={dismiss} />
    </ToastCtx.Provider>
  )
}
