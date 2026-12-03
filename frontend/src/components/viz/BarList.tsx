import { useRef, type ReactNode } from 'react'
import styled from 'styled-components'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { numeric, t } from '../../theme/tokens'

export interface BarItem {
  key: string
  label: ReactNode
  value: number
  display: ReactNode
  detail?: ReactNode
  highlight?: boolean
  onClick?: () => void
}

const List = styled.ol`
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 16px;
  li { display: grid; gap: 7px; }
  li.click { cursor: pointer; }
  .row { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; font-size: 13.5px; }
  .label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: ${t.c.text}; font-weight: 600; }
  .value { color: ${t.c.text}; font-weight: 600; white-space: nowrap; letter-spacing: -0.02em; ${numeric} }
  .track { height: 8px; border-radius: ${t.radius.pill}; background: ${t.c.sunken}; overflow: hidden; }
  .fill { height: 100%; border-radius: inherit; background: ${t.c.ink}; transform-origin: left; }
  li.hl .fill { background: ${t.c.accent}; }
  li.click:hover .fill { opacity: 0.8; }
  .detail { font-size: 12px; color: ${t.c.muted}; }
`
/** Barras horizontais em pill. O item destacado usa o acento; o resto, grafite. */
export function BarList({ items }: { items: BarItem[] }) {
  const ref = useRef<HTMLOListElement>(null)
  const max = Math.max(...items.map((i) => i.value), 1e-9)
  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      gsap.from(ref.current!.querySelectorAll('.fill'), { scaleX: 0, duration: 0.9, stagger: 0.05, ease: 'power3.out' })
    },
    { dependencies: [items.map((i) => i.key + i.value).join()], scope: ref },
  )
  return (
    <List ref={ref}>
      {items.map((i) => (
        <li key={i.key} className={(i.highlight ? 'hl ' : '') + (i.onClick ? 'click' : '')} onClick={i.onClick}>
          <div className="row"><span className="label">{i.label}</span><span className="value">{i.display}</span></div>
          <div className="track"><div className="fill" style={{ width: `${(i.value / max) * 100}%` }} /></div>
          {i.detail && <div className="detail">{i.detail}</div>}
        </li>
      ))}
    </List>
  )
}
