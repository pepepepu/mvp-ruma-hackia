import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import styled from 'styled-components'
import { gsap, prefersReducedMotion } from '../../motion'
import { numeric, t } from '../../theme/tokens'
import { Icon } from '../Icon'

const Root = styled.li<{ $active: boolean }>`
  list-style: none;
  & + & { border-top: 1px solid ${t.c.line}; }
  .row {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 14px;
    width: 100%;
    padding: 16px 0;
    text-align: left;
    color: inherit;
  }
  .title { display: flex; align-items: center; gap: 10px; min-width: 0; font-size: 15px; font-weight: 600; letter-spacing: -0.015em; color: ${t.c.text}; }
  .title .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .title .sep { width: 1px; height: 14px; background: ${t.c.line}; flex: none; }
  .sub { margin-top: 3px; font-size: 13px; color: ${t.c.muted}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .value { font-size: 15px; font-weight: 600; letter-spacing: -0.02em; color: ${t.c.text}; text-align: right; white-space: nowrap; ${numeric} }
  .value small { display: block; margin-top: 2px; font-size: 11.5px; font-weight: 500; letter-spacing: 0; color: ${t.c.muted}; }
  .chev {
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border-radius: ${t.radius.pill};
    background: ${(p) => (p.$active ? t.c.ink : t.c.sunken)};
    color: ${(p) => (p.$active ? t.c.onInk : t.c.text)};
    transition: background 0.25s ease, color 0.25s ease;
  }
  .row:hover .chev { background: ${(p) => (p.$active ? t.c.ink : t.c.sunkenStrong)}; }
  .chev svg { transition: transform 0.35s ease; }
  .panel { overflow: hidden; }
  .inner { padding: 0 0 20px; }
`

export interface ListRowProps {
  leading?: ReactNode
  title: ReactNode
  tag?: ReactNode
  subtitle?: ReactNode
  value?: ReactNode
  /** Conteúdo que abre ao clicar (acordeão). Sem ele, a linha é um botão simples. */
  children?: ReactNode
  open?: boolean
  onToggle?: (open: boolean) => void
  /** Linha sem conteúdo: ação ao clicar. */
  onClick?: () => void
  active?: boolean
  defaultOpen?: boolean
}

/** Item de lista no estilo "projetos recentes": ícone, nome com etiqueta, valor e um botão redondo que abre os detalhes. */
export function ListRow({ leading, title, tag, subtitle, value, children, open: controlled, onToggle, onClick, active, defaultOpen = false }: ListRowProps) {
  const [inner, setInner] = useState(defaultOpen)
  const open = controlled ?? inner
  const panel = useRef<HTMLDivElement>(null)
  const chev = useRef<HTMLSpanElement>(null)
  const first = useRef(true)
  const expandable = children !== undefined

  useLayoutEffect(() => {
    const el = panel.current
    const instant = first.current || prefersReducedMotion()
    first.current = false
    if (chev.current) gsap.to(chev.current.firstElementChild, { rotate: open ? 180 : 0, duration: instant ? 0 : 0.35, ease: 'power2.inOut' })
    if (!el) return
    if (instant) {
      gsap.set(el, { height: open ? 'auto' : 0, autoAlpha: open ? 1 : 0 })
      return
    }
    if (open) gsap.fromTo(el, { height: 0, autoAlpha: 0 }, { height: 'auto', autoAlpha: 1, duration: 0.45, ease: 'power3.out' })
    else gsap.to(el, { height: 0, autoAlpha: 0, duration: 0.3, ease: 'power2.inOut' })
  }, [open])

  const toggle = () => {
    if (!expandable) return onClick?.()
    const next = !open
    setInner(next)
    onToggle?.(next)
  }

  return (
    <Root $active={!!(active ?? (expandable && open))}>
      <button type="button" className="row" aria-expanded={expandable ? open : undefined} aria-pressed={!expandable && active !== undefined ? active : undefined} onClick={toggle}>
        {leading ?? <span />}
        <span style={{ minWidth: 0 }}>
          <span className="title"><span className="name">{title}</span>{tag && <><span className="sep" aria-hidden />{tag}</>}</span>
          {subtitle && <span className="sub" style={{ display: 'block' }}>{subtitle}</span>}
        </span>
        {value !== undefined ? <span className="value">{value}</span> : <span />}
        <span className="chev" ref={chev} aria-hidden>
          <Icon name={expandable ? 'caretDown' : 'next'} size={15} weight="bold" />
        </span>
      </button>
      {expandable && (
        <div className="panel" ref={panel}>
          <div className="inner">{open && children}</div>
        </div>
      )}
    </Root>
  )
}

export const ListRows = styled.ul`
  margin: 0;
  padding: 0;
`
