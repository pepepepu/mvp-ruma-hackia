import { useRef, type ReactNode } from 'react'
import styled from 'styled-components'
import { theme as t } from '../../theme/tokens'
import { gsap, prefersReducedMotion, useGSAP } from '../screen/motion'

export interface BarItem {
  key: string
  label: ReactNode
  value: number
  display: ReactNode
  detail?: ReactNode
  highlight?: boolean
}

const List = styled.ol`
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 12px;
  li { display: grid; gap: 5px; }
  .row { display: flex; justify-content: space-between; gap: 10px; font-size: 13px; }
  .label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: ${t.color.text}; font-weight: 600; }
  .value { color: ${t.color.text}; font-weight: 700; white-space: nowrap; }
  .track { height: 10px; border-radius: 999px; background: ${t.color.borderSoft}; overflow: hidden; }
  .fill { height: 100%; border-radius: inherit; background: color-mix(in srgb, ${t.color.primary} 55%, transparent); transform-origin: left; }
  li.hl .fill { background: ${t.color.amber}; }
  li.hl .label { color: ${t.color.amber}; }
  .detail { font-size: 11.5px; color: ${t.color.muted}; }
`
export function BarList({ items }: { items: BarItem[] }) {
  const ref = useRef<HTMLOListElement>(null)
  const max = Math.max(...items.map((i) => i.value), 1e-9)
  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      gsap.from(ref.current!.querySelectorAll('.fill'), { scaleX: 0, duration: 0.8, stagger: 0.05, ease: 'power3.out' })
    },
    { dependencies: [items.map((i) => i.key + i.value).join()], scope: ref },
  )
  return (
    <List ref={ref}>
      {items.map((i) => (
        <li key={i.key} className={i.highlight ? 'hl' : undefined}>
          <div className="row"><span className="label">{i.label}</span><span className="value">{i.display}</span></div>
          <div className="track"><div className="fill" style={{ width: `${(i.value / max) * 100}%` }} /></div>
          {i.detail && <div className="detail">{i.detail}</div>}
        </li>
      ))}
    </List>
  )
}
