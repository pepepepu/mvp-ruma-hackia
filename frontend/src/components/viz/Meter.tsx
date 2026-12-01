import { useRef } from 'react'
import styled from 'styled-components'
import { theme as t } from '../../theme/tokens'
import { gsap, prefersReducedMotion, useGSAP } from '../screen/motion'

const Root = styled.div`
  .row { display: flex; justify-content: space-between; gap: 8px; font-size: 12.5px; color: ${t.color.muted}; margin-bottom: 6px; }
  .row b { color: ${t.color.text}; font-weight: 700; }
  .track { position: relative; height: 8px; border-radius: 999px; background: ${t.color.borderSoft}; }
  .fill { position: absolute; inset: 0 auto 0 0; border-radius: inherit; transform-origin: left; }
  .mark { position: absolute; top: -4px; width: 2px; height: 16px; border-radius: 2px; background: ${t.color.text}; opacity: 0.55; }
  .legend { margin-top: 5px; font-size: 11px; color: ${t.color.subtle}; }
`
export interface MeterProps {
  label: string
  value: number | null
  display: string
  reference?: number | null
  referenceLabel?: string
  tone?: 'primary' | 'amber'
}

export function Meter({ label, value, display, reference, referenceLabel, tone = 'primary' }: MeterProps) {
  const ref = useRef<HTMLDivElement>(null)
  const v = Math.min(1, Math.max(0, value ?? 0))
  useGSAP(
    () => {
      const fill = ref.current!.querySelector('.fill')
      if (prefersReducedMotion()) gsap.set(fill, { scaleX: v })
      else gsap.fromTo(fill, { scaleX: 0 }, { scaleX: v, duration: 0.8, ease: 'power3.out' })
    },
    { dependencies: [v], scope: ref },
  )
  return (
    <Root ref={ref}>
      <div className="row"><span>{label}</span><b>{display}</b></div>
      <div className="track">
        <span className="fill" style={{ width: '100%', background: tone === 'amber' ? t.color.amber : t.color.primary, transform: `scaleX(${v})` }} />
        {reference !== null && reference !== undefined && <span className="mark" style={{ left: `calc(${Math.min(1, Math.max(0, reference)) * 100}% - 1px)` }} />}
      </div>
      {referenceLabel && <div className="legend">{referenceLabel}</div>}
    </Root>
  )
}
