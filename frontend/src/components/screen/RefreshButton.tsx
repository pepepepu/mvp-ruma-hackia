import { ArrowClockwiseIcon } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import styled from 'styled-components'
import { theme as t } from '../../theme/tokens'
import { gsap, prefersReducedMotion, useGSAP } from './motion'

const Button = styled.button`
  display: inline-grid;
  place-items: center;
  width: ${t.control.height};
  height: ${t.control.height};
  padding: 0;
  border-radius: ${t.radius.sm};
  border: 1px solid ${t.color.border};
  background: ${t.color.surface};
  color: ${t.color.text};
  cursor: pointer;
  transition: border-color 0.2s ease, color 0.2s ease;
  &:hover:not(:disabled) { border-color: ${t.color.primaryBorder}; color: ${t.color.primaryText}; }
  &:disabled { cursor: progress; }
  &:focus-visible { outline: 3px solid ${t.color.focus}; outline-offset: 2px; }
  svg { display: block; }
`
export function RefreshButton({ onRefresh, label = 'Atualizar' }: { onRefresh: () => unknown | Promise<unknown>; label?: string }) {
  const [busy, setBusy] = useState(false)
  const iconRef = useRef<SVGSVGElement>(null)
  const spin = useRef<gsap.core.Tween>(null)

  useGSAP(
    () => {
      const el = iconRef.current
      if (!el || prefersReducedMotion()) return
      if (busy) {
        spin.current = gsap.to(el, { rotate: '+=360', duration: 0.8, ease: 'none', repeat: -1 })
      } else if (spin.current) {
        spin.current.kill()
        spin.current = null
        const r = Number(gsap.getProperty(el, 'rotate'))
        gsap.to(el, { rotate: Math.ceil(r / 360) * 360 + 360, duration: 0.6, ease: 'power2.out', onComplete: () => void gsap.set(el, { rotate: 0 }) })
      }
    },
    { dependencies: [busy] },
  )

  const run = async () => {
    if (busy) return
    setBusy(true)
    const started = performance.now()
    try {
      await onRefresh()
    } finally {
      const wait = Math.max(0, 450 - (performance.now() - started))
      setTimeout(() => setBusy(false), wait)
    }
  }

  return (
    <Button type="button" onClick={run} disabled={busy} aria-label={label} title={label} aria-busy={busy}>
      <ArrowClockwiseIcon ref={iconRef} size={18} weight="bold" aria-hidden="true" />
    </Button>
  )
}
