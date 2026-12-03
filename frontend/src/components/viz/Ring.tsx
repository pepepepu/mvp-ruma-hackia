import { useRef, type ReactNode } from 'react'
import styled from 'styled-components'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { numeric, t } from '../../theme/tokens'

const Root = styled.div<{ $size: number }>`
  position: relative;
  width: ${(p) => p.$size}px;
  height: ${(p) => p.$size}px;
  flex: none;
  svg { transform: rotate(-90deg); }
  .center { position: absolute; inset: 0; display: grid; place-items: center; font-weight: 600; font-size: ${(p) => Math.round(p.$size / 4.4)}px; color: ${t.c.text}; letter-spacing: -0.03em; ${numeric} }
`
export function Ring({ value, size = 56, stroke = 5, tone = 'ink', children }: { value: number | null; size?: number; stroke?: number; tone?: 'ink' | 'accent'; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const target = c * (1 - Math.min(1, Math.max(0, value ?? 0)))
  useGSAP(
    () => {
      const arc = ref.current!.querySelector('[data-arc]')
      if (prefersReducedMotion()) gsap.set(arc, { strokeDashoffset: target })
      else gsap.fromTo(arc, { strokeDashoffset: c }, { strokeDashoffset: target, duration: 1, ease: 'power3.out' })
    },
    { dependencies: [target], scope: ref },
  )
  return (
    <Root ref={ref} $size={size}>
      <svg width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} style={{ stroke: t.c.sunken }} />
        <circle data-arc cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c} style={{ stroke: tone === 'accent' ? t.c.accent : t.c.ink }} />
      </svg>
      <span className="center">{children}</span>
    </Root>
  )
}
