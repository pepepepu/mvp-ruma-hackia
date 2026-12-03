import { useLayoutEffect, useRef } from 'react'
import { gsap, prefersReducedMotion } from '../../motion'

/**
 * Número que conta até o valor novo. O texto é escrito direto no DOM durante a animação,
 * então re-renderizações no meio não fazem o número piscar.
 */
export function CountUp({ value, format, duration = 1.1, className }: { value: number; format: (n: number) => string; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const shown = useRef<number | null>(null)
  const fmtRef = useRef(format)
  fmtRef.current = format

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const from = shown.current ?? 0
    if (prefersReducedMotion() || from === value || !Number.isFinite(value)) {
      el.textContent = fmtRef.current(value)
      shown.current = value
      return
    }
    const box = { v: from }
    const tween = gsap.to(box, {
      v: value,
      duration,
      ease: 'power3.out',
      onUpdate: () => {
        shown.current = box.v
        el.textContent = fmtRef.current(box.v)
      },
      onComplete: () => {
        shown.current = value
        el.textContent = fmtRef.current(value)
      },
    })
    return () => void tween.kill()
  }, [value, duration])

  return <span ref={ref} className={className} aria-label={format(value)} />
}
