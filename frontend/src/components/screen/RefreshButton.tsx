import { useRef, useState } from 'react'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { Button } from '../ui'

/** Botão redondo de atualizar: o ícone gira enquanto busca e para com um giro completo. */
export function RefreshButton({ onRefresh, label = 'Atualizar' }: { onRefresh: () => unknown | Promise<unknown>; label?: string }) {
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  const spin = useRef<gsap.core.Tween>(null)

  useGSAP(
    () => {
      const el = ref.current?.querySelector('svg')
      if (!el || prefersReducedMotion()) return
      if (busy) spin.current = gsap.to(el, { rotate: '+=360', duration: 0.8, ease: 'none', repeat: -1 })
      else if (spin.current) {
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
      setTimeout(() => setBusy(false), Math.max(0, 450 - (performance.now() - started)))
    }
  }

  return <Button ref={ref} variant="outline" icon="refresh" onClick={run} disabled={busy} aria-label={label} title={label} aria-busy={busy} />
}
