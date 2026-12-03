import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import styled from 'styled-components'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { MOBILE, t } from '../../theme/tokens'
import type { DockPanel } from '../floating'
import { Button } from '../ui'
import { Brand } from './Brand'
import { NavPills } from './NavPills'
import { ScopeMenu } from './ScopeMenu'
import { SettingsMenu } from './SettingsMenu'
import { WellSearch } from './WellSearch'

const Bar = styled.header<{ $scrolled: boolean; $overlay: boolean }>`
  position: ${(p) => (p.$overlay ? 'fixed' : 'sticky')};
  top: 0;
  left: 0;
  right: 0;
  z-index: 40;
  padding: 18px 0 14px;
  background: ${(p) => (p.$overlay ? 'transparent' : `color-mix(in srgb, ${t.c.canvas} ${p.$scrolled ? '82%' : '100%'}, transparent)`)};
  backdrop-filter: ${(p) => (p.$scrolled && !p.$overlay ? 'blur(14px) saturate(1.4)' : 'none')};
  pointer-events: ${(p) => (p.$overlay ? 'none' : 'auto')};
  .inner > * { pointer-events: auto; }
  ${(p) => p.$overlay && `a.home { padding: 5px 16px 5px 5px; border-radius: ${t.radius.pill}; background: ${t.c.surface}; box-shadow: ${t.shadow.raised}; } .tools > button, .avatar { box-shadow: ${t.shadow.raised}; }`}
  transition: background 0.3s ease;
  .inner {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 20px;
    max-width: 1680px;
    margin: 0 auto;
    padding: 0 32px;
  }
  .nav { display: flex; justify-content: center; min-width: 0; }
  .tools { display: flex; align-items: center; gap: 8px; }
  .avatar {
    display: grid;
    place-items: center;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: ${t.c.ink};
    color: ${t.c.onInk};
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  a.home { text-decoration: none; display: inline-flex; }
  /* Telas médias: navegação ganha uma linha própria, centralizada. */
  @media (max-width: 1320px) {
    .inner { grid-template-columns: auto 1fr; row-gap: 14px; }
    .tools { justify-content: flex-end; }
    .nav { grid-column: 1 / -1; grid-row: 2; justify-content: flex-start; }
  }
  ${MOBILE} {
    padding: 12px 0 10px;
    .inner { padding: 0 16px; gap: 10px; }
    .tools { gap: 6px; min-width: 0; }
    .tools > [data-dock-toggle], .tools > [aria-label='Ajustes'] { width: 40px !important; height: 40px !important; }
    .avatar, .hide-sm { display: none !important; }
    a.home .word { display: none; }
  }
`

/** Topo da aplicação: marca, navegação em pill, escopo da fila, busca, ajuda e ajustes. */
export function TopBar({ panel, onPanel, overlay = false }: { panel: DockPanel | null; onPanel: (p: DockPanel | null) => void; overlay?: boolean }) {
  const ref = useRef<HTMLElement>(null)
  const [scrolled, setScrolled] = useState(false)

  // Altura do topo em --bar-h, para telas em tela cheia posicionarem o que flutua abaixo dele.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const set = () => document.documentElement.style.setProperty('--bar-h', `${Math.round(el.getBoundingClientRect().height)}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const on = () => setScrolled(scrollY > 8)
    on()
    addEventListener('scroll', on, { passive: true })
    return () => removeEventListener('scroll', on)
  }, [])

  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      gsap.fromTo(gsap.utils.selector(ref)('.home, .nav, .tools > *'), { autoAlpha: 0, y: -12 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: 'power3.out', stagger: 0.05, clearProps: 'transform,opacity,visibility' })
    },
    { scope: ref },
  )

  const toggle = (p: DockPanel) => onPanel(panel === p ? null : p)

  return (
    <Bar ref={ref} $scrolled={scrolled} $overlay={overlay} className="no-print">
      <div className="inner">
        <Link to="/fila" className="home" aria-label="Ruma: ir para a fila"><Brand /></Link>
        <div className="nav"><NavPills /></div>
        <div className="tools">
          <ScopeMenu />
          <WellSearch />
          <Button className="hide-sm" data-dock-toggle variant={panel === 'method' ? 'solid' : 'outline'} icon="calculator" aria-label="Como a fila é calculada" title="Como a fila é calculada" aria-expanded={panel === 'method'} onClick={() => toggle('method')} style={{ width: 48, height: 48 }} />
          <Button data-dock-toggle variant={panel === 'help' ? 'solid' : 'outline'} icon="question" aria-label="Ajuda: como usar a Ruma" title="Ajuda" aria-expanded={panel === 'help'} onClick={() => toggle('help')} style={{ width: 48, height: 48 }} />
          <SettingsMenu />
          <span className="avatar" title="Engenharia de produção" aria-label="Engenharia de produção">EP</span>
        </div>
      </div>
    </Bar>
  )
}
