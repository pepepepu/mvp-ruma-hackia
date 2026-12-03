import { useRef } from 'react'
import styled from 'styled-components'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { t } from '../../theme/tokens'

export type TickTone = 'accent' | 'ink' | 'muted'

const Root = styled.div<{ $h: number }>`
  display: flex;
  align-items: flex-end;
  gap: 5px;
  height: ${(p) => p.$h}px;
  overflow: hidden;
  i { flex: none; width: 1.5px; height: 100%; border-radius: 2px; transform-origin: bottom; }
  i.accent { background: ${t.c.accent}; }
  i.ink { background: ${t.c.ink}; }
  i.muted { background: ${t.c.subtle}; }
  i.off { background: ${t.c.line}; }
`

/**
 * Fileira de traços verticais: `filled` acesos na cor do grupo, o resto apagado.
 * Mostra proporção sem precisar de eixo, como uma régua.
 */
export function TickBar({ filled, total, tone = 'ink', height = 56 }: { filled: number; total: number; tone?: TickTone; height?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useGSAP(
    () => {
      if (prefersReducedMotion() || !ref.current) return
      gsap.fromTo(ref.current.children, { scaleY: 0 }, { scaleY: 1, duration: 0.5, ease: 'power3.out', stagger: { each: 0.018, from: 'start' }, delay: 0.15 })
    },
    { dependencies: [filled, total], scope: ref },
  )
  return (
    <Root ref={ref} $h={height} aria-hidden>
      {Array.from({ length: total }, (_, i) => <i key={i} className={i < filled ? tone : 'off'} />)}
    </Root>
  )
}

/** Distribui `total` traços entre grupos proporcionalmente (cada grupo com valor ganha ao menos 1). */
export function tickShares(values: number[], total: number): number[] {
  const sum = values.reduce((a, b) => a + b, 0)
  if (!sum) return values.map(() => 0)
  const raw = values.map((v) => (v / sum) * total)
  const out = raw.map((r, i) => (values[i]! > 0 ? Math.max(1, Math.floor(r)) : 0))
  let left = total - out.reduce((a, b) => a + b, 0)
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0])
  for (const [, i] of order) {
    if (left <= 0) break
    if (values[i]! > 0) {
      out[i]!++
      left--
    }
  }
  return out
}
