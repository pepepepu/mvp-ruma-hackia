import { createContext } from 'react'

export type ToastKind = 'success' | 'error' | 'warning' | 'info'

export interface ToastItem {
  id: number
  kind: ToastKind
  title: string
  description?: string
  duration: number
}

export interface ToastApi {
  show: (kind: ToastKind, title: string, description?: string, duration?: number) => number
  success: (title: string, description?: string) => number
  error: (title: string, description?: string) => number
  warning: (title: string, description?: string) => number
  info: (title: string, description?: string) => number
  dismiss: (id: number) => void
}

export const ToastCtx = createContext<ToastApi | null>(null)
