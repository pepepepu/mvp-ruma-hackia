import { useCallback, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import gsap from 'gsap'
import { ACCENTS, type AccentId, type ThemeName } from './palette'

const THEME_KEY = 'ruma.theme'
const ACCENT_KEY = 'ruma.accent'

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Sem armazenamento (janela privada): a escolha vale só nesta visita.
  }
}

const root = () => document.documentElement
const accentValue = (id: string | null) => ACCENTS.find((a) => a.id === id)?.value ?? ACCENTS[0].value

// Aplica as escolhas salvas antes do primeiro desenho.
root().setAttribute('data-theme', read(THEME_KEY) === 'dark' ? 'dark' : 'light')
root().style.setProperty('--accent', accentValue(read(ACCENT_KEY)))

/** Estado de aparência compartilhado entre componentes, sem contexto. */
let state = {
  theme: (read(THEME_KEY) === 'dark' ? 'dark' : 'light') as ThemeName,
  accent: (ACCENTS.some((a) => a.id === read(ACCENT_KEY)) ? read(ACCENT_KEY) : ACCENTS[0].id) as AccentId,
}
const listeners = new Set<() => void>()
const emit = (next: Partial<typeof state>) => {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

type ViewTransitionDoc = Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } }
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function useAppearance() {
  const snap = useSyncExternalStore(subscribe, () => state)

  /** Modo noite: o tema novo se abre num círculo a partir do botão clicado. */
  const toggleTheme = useCallback(async (origin?: HTMLElement | null) => {
    const next: ThemeName = state.theme === 'dark' ? 'light' : 'dark'
    const apply = () => {
      root().setAttribute('data-theme', next)
      write(THEME_KEY, next)
      emit({ theme: next })
    }
    const doc = document as ViewTransitionDoc
    if (!doc.startViewTransition || reduced()) return apply()
    const box = origin?.getBoundingClientRect()
    const x = box ? box.left + box.width / 2 : innerWidth / 2
    const y = box ? box.top + box.height / 2 : 0
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    const r = root()
    r.style.setProperty('--vt-x', x + 'px')
    r.style.setProperty('--vt-y', y + 'px')
    r.style.setProperty('--vt-r', '0px')
    r.style.setProperty('--vt-d', '0.8s')
    const vt = doc.startViewTransition(() => flushSync(apply))
    await vt.ready
    gsap.fromTo(r, { '--vt-r': '0px' }, { '--vt-r': radius + 'px', duration: 0.78, ease: 'power2.inOut' })
  }, [])

  /** Troca o acento: a cor desliza da antiga para a nova em toda a tela. */
  const setAccent = useCallback((id: AccentId) => {
    write(ACCENT_KEY, id)
    emit({ accent: id })
    const value = accentValue(id)
    if (reduced()) root().style.setProperty('--accent', value)
    else gsap.to(root(), { '--accent': value, duration: 0.6, ease: 'power2.inOut' })
  }, [])

  return { theme: snap.theme, accent: snap.accent, toggleTheme, setAccent }
}
