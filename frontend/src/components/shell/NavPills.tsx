import { useRef } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import styled from 'styled-components'
import { fmt } from '../../domain/format'
import { useRuma } from '../../state/useRuma'
import { t } from '../../theme/tokens'
import { VIEWS } from '../routes'
import { useSlidingIndicator } from '../ui'

const Nav = styled.nav`
  position: relative;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  border-radius: ${t.radius.pill};
  background: ${t.c.surface};
  box-shadow: ${t.shadow.card};
  overflow-x: auto;
  scrollbar-width: none;
  &::-webkit-scrollbar { display: none; }
  .pill { position: absolute; left: 0; top: 0; border-radius: ${t.radius.pill}; background: ${t.c.ink}; opacity: 0; pointer-events: none; }
  a {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex: none;
    height: 40px;
    padding: 0 16px;
    border-radius: ${t.radius.pill};
    font-size: 14px;
    font-weight: 500;
    color: ${t.c.text2};
    text-decoration: none;
    white-space: nowrap;
    transition: color 0.25s ease;
  }
  a:hover { color: ${t.c.text}; }
  a.active { color: ${t.c.onInk}; }
  .count {
    min-width: 22px;
    height: 20px;
    padding: 0 6px;
    display: inline-grid;
    place-items: center;
    border-radius: ${t.radius.pill};
    background: ${t.c.accent};
    color: ${t.c.onAccent};
    font-size: 11px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
`

/** Navegação principal em pill. O fundo grafite desliza até a tela aberta. */
export function NavPills() {
  const { summary } = useRuma()
  const { pathname } = useLocation()
  const box = useRef<HTMLElement>(null)
  const pill = useRef<HTMLSpanElement>(null)
  const toInvestigate = summary?.totals.byStatus.Investigar ?? 0
  useSlidingIndicator(box, pill, 'a.active', pathname)

  return (
    <Nav ref={box} aria-label="Menu principal">
      <span ref={pill} className="pill" aria-hidden />
      {VIEWS.filter((v) => !v.settings).map((v) => (
        <NavLink key={v.path} to={v.path}>
          {v.short}
          {v.path === '/fila' && toInvestigate > 0 && <span className="count" aria-label={`${toInvestigate} para investigar`}>{fmt(toInvestigate)}</span>}
        </NavLink>
      ))}
    </Nav>
  )
}
