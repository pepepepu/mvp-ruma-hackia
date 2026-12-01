import { useCallback, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import gsap from 'gsap'
import type { ThemeName } from './themes'

const KEY = 'ruma.theme'

function initialTheme(): ThemeName {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const apply = (t: ThemeName) => document.documentElement.setAttribute('data-theme', t)
apply(initialTheme())

type ViewTransitionDoc = Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> } }

export function useTheme() {
  const [theme, setTheme] = useState<ThemeName>(initialTheme)

  useEffect(() => {
    apply(theme)
    try {
      localStorage.setItem(KEY, theme)
    } catch {
    }
  }, [theme])

  const toggle = useCallback(
    async (origin?: HTMLElement | null) => {
      const next: ThemeName = theme === 'dark' ? 'light' : 'dark'
      const doc = document as ViewTransitionDoc
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (!doc.startViewTransition || reduce) {
        setTheme(next)
        return
      }
      const root = document.documentElement
      const box = origin?.getBoundingClientRect()
      const x = box ? box.left + box.width / 2 : innerWidth / 2
      const y = box ? box.top + box.height / 2 : innerHeight / 2
      const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
      const duration = 0.8
      root.style.setProperty('--vt-x', x + 'px')
      root.style.setProperty('--vt-y', y + 'px')
      root.style.setProperty('--vt-r', '0px')
      root.style.setProperty('--vt-d', duration + 's')
      const vt = doc.startViewTransition(() => {
        flushSync(() => setTheme(next))
        apply(next)
      })
      await vt.ready
      gsap.fromTo(root, { '--vt-r': '0px' }, { '--vt-r': radius + 'px', duration: duration - 0.02, ease: 'power2.inOut' })
    },
    [theme],
  )

  return { theme, toggle }
}
