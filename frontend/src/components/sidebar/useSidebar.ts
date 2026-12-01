import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

const KEY = 'ruma.sidebar.collapsed'
export const MOBILE_QUERY = '(max-width: 720px)'

function initialCollapsed() {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved !== null) return saved === '1'
  } catch {
  }
  return window.matchMedia('(max-width: 1150px)').matches
}

export function useSidebar() {
  const [collapsed, setCollapsed] = useState(initialCollapsed)
  const [mobileOpen, setMobileOpen] = useState(false)

  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(KEY, c ? '0' : '1')
      } catch {
      }
      return !c
    })
  }, [])

  const isMobile = useMediaQuery(MOBILE_QUERY)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        toggleCollapsed()
      }
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleCollapsed])

  return { collapsed, toggleCollapsed, mobileOpen: mobileOpen && isMobile, setMobileOpen, isMobile }
}

export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(query)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => window.matchMedia(query).matches,
  )
}
