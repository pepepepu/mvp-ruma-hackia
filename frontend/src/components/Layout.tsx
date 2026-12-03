import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import styled from 'styled-components'
import { MOBILE } from '../theme/tokens'
import { FloatingDock, HelpFab, useHelpChat, type DockPanel } from './floating'
import { TopBar } from './shell/TopBar'

const Main = styled.main<{ $full: boolean }>`
  max-width: 1680px;
  margin: 0 auto;
  padding: 26px 32px 64px;
  ${MOBILE} { padding: 14px 16px 48px; }
  ${(p) => p.$full && 'max-width: none; padding: 0 !important;'}
`
/** Telas em tela cheia (o mapa): o topo flutua por cima do conteúdo. */
const FULL = new Set(['/mapa'])

export function Layout() {
  const { pathname } = useLocation()
  const [panel, setPanel] = useState<DockPanel | null>(null)
  const chat = useHelpChat()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  // Atalho "?" abre/fecha a ajuda, exceto enquanto se digita em algum campo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey) return
      const el = e.target as HTMLElement
      if (el.closest?.('input, textarea, select, [contenteditable="true"]')) return
      e.preventDefault()
      setPanel((p) => (p === 'help' ? null : 'help'))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <TopBar panel={panel} onPanel={setPanel} overlay={FULL.has(pathname)} />
      <Main id="screen" $full={FULL.has(pathname)}>
        <Outlet />
      </Main>
      <FloatingDock shown={panel} onChange={setPanel} chat={chat} />
      <HelpFab open={panel === 'help'} onToggle={() => setPanel((p) => (p === 'help' ? null : 'help'))} />
    </>
  )
}
