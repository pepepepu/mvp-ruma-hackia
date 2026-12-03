import { useRef } from 'react'
import styled from 'styled-components'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { numeric, t } from '../../theme/tokens'

const Root = styled.div`
  .row { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 9px; font-size: 13px; color: ${t.c.muted}; }
  .row b { color: ${t.c.text}; font-size: 15px; font-weight: 600; letter-spacing: -0.02em; ${numeric} }
  .track { position: relative; height: 8px; border-radius: ${t.radius.pill}; background: ${t.c.sunken}; }
  .fill { position: absolute; inset: 0; border-radius: inherit; transform-origin: left; }
  .mark { position: absolute; top: -5px; width: 2px; height: 18px; border-radius: 2px; background: ${t.c.ink}; }
  .legend { margin-top: 7px; font-size: 12px; color: ${t.c.muted}; }
`
export interface MeterProps {
  label: string
  value: number | null
  display: string
  reference?: number | null
  referenceLabel?: string
  /** accent = fora do normal. */
  tone?: 'ink' | 'accent'
}

/** Barra de progresso em pill com uma marca de referência (ex.: mediana dos parecidos). */
export function Meter({ label, value, display, reference, referenceLabel, tone = 'ink' }: MeterProps) {
  const ref = useRef<HTMLDivElement>(null)
  const v = Math.min(1, Math.max(0, value ?? 0))
  useGSAP(
    () => {
      const fill = ref.current!.querySelector('.fill')
      if (prefersReducedMotion()) gsap.set(fill, { scaleX: v })
      else gsap.fromTo(fill, { scaleX: 0 }, { scaleX: v, duration: 0.9, ease: 'power3.out' })
    },
    { dependencies: [v], scope: ref },
  )
  return (
    <Root ref={ref}>
      <div className="row"><span>{label}</span><b>{display}</b></div>
      <div className="track">
        <span className="fill" style={{ background: tone === 'accent' ? t.c.accent : t.c.ink, transform: `scaleX(${v})` }} />
        {reference !== null && reference !== undefined && <span className="mark" style={{ left: `calc(${Math.min(1, Math.max(0, reference)) * 100}% - 1px)` }} />}
      </div>
      {referenceLabel && <div className="legend">{referenceLabel}</div>}
    </Root>
  )
}
