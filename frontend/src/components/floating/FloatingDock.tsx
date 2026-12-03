import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import type { HelpAction } from '../../domain/help'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { MOBILE, t } from '../../theme/tokens'
import { HelpChat } from './HelpChat'
import { MethodologyPanel } from './MethodologyPanel'
import type { HelpChatState } from './useHelpChat'

export type DockPanel = 'method' | 'help'

const Dock = styled.div.attrs({ className: 'no-print' })`
  position: fixed;
  top: 92px;
  right: 24px;
  z-index: 45;
  pointer-events: none;
  ${MOBILE} { inset: auto 0 0 0; top: auto; right: 0; }
`
const Panel = styled.div<{ $wide: boolean }>`
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  width: min(${(p) => (p.$wide ? 520 : 420)}px, calc(100vw - 48px));
  max-height: ${(p) => (p.$wide ? 'min(calc(100dvh - 116px), max(640px, 72dvh))' : 'min(680px, calc(100dvh - 116px))')};
  min-height: ${(p) => (p.$wide ? 'min(560px, calc(100dvh - 116px))' : 'auto')};
  border-radius: ${t.radius.card};
  background: ${t.c.surface};
  box-shadow: ${t.shadow.raised}, inset 0 0 0 1px ${t.c.lineSoft};
  overflow: hidden;
  transform-origin: top right;
  ${MOBILE} {
    position: relative;
    width: 100%;
    max-height: 86dvh;
    min-height: auto;
    border-radius: 24px 24px 0 0;
    transform-origin: bottom center;
    padding-bottom: env(safe-area-inset-bottom);
  }
`
const Backdrop = styled.div`
  display: none;
  ${MOBILE} { display: block; position: fixed; inset: 0; background: ${t.c.scrim}; pointer-events: auto; }
`
const mobile = () => window.matchMedia('(max-width: 720px)').matches

/** Painéis de apoio (cálculo da fila e ajuda), abertos pelos botões do topo. */
export function FloatingDock({ shown, onChange, chat }: { shown: DockPanel | null; onChange: (p: DockPanel | null) => void; chat: HelpChatState }) {
  const dockRef = useRef<HTMLDivElement>(null)
  const closing = useRef(false)
  const navigate = useNavigate()

  useGSAP(
    () => {
      if (!shown || prefersReducedMotion()) return
      const isMobile = mobile()
      gsap.fromTo('[data-panel]', isMobile ? { yPercent: 100 } : { autoAlpha: 0, y: -12, scale: 0.97 }, { autoAlpha: 1, y: 0, yPercent: 0, scale: 1, duration: 0.45, ease: 'power3.out' })
      gsap.fromTo('[data-backdrop]', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 })
      gsap.from('[data-panel-item], [data-msg]', { autoAlpha: 0, y: 10, duration: 0.4, stagger: 0.05, delay: 0.12, ease: 'power2.out' })
    },
    { dependencies: [shown], scope: dockRef },
  )

  const hide = (then: () => void) => {
    const panel = dockRef.current?.querySelector('[data-panel]')
    if (!panel || prefersReducedMotion()) return then()
    if (closing.current) return
    closing.current = true
    const backdrop = dockRef.current?.querySelector('[data-backdrop]')
    if (backdrop) gsap.to(backdrop, { autoAlpha: 0, duration: 0.2 })
    gsap.to(panel, {
      ...(mobile() ? { yPercent: 100 } : { autoAlpha: 0, y: -8, scale: 0.98 }),
      duration: 0.22,
      ease: 'power2.in',
      onComplete: () => {
        closing.current = false
        then()
      },
    })
  }
  const close = () => hide(() => onChange(null))

  useEffect(() => {
    if (!shown) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element
      if (mobile() || dockRef.current?.contains(target) || target.closest?.('dialog, [data-dock-toggle]')) return
      close()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  })

  const onAction = (action: HelpAction) => {
    if (action.kind === 'panel') return hide(() => onChange(action.panel))
    if (action.kind === 'route') {
      navigate(action.to)
      if (mobile()) close()
    }
  }

  if (!shown) return null
  return (
    <Dock ref={dockRef}>
      <Backdrop data-backdrop onClick={close} />
      <Panel data-panel $wide={shown === 'help'} role="dialog" aria-labelledby={`panel-${shown}-title`}>
        {shown === 'method' ? <MethodologyPanel onClose={close} /> : <HelpChat chat={chat} onClose={close} onAction={onAction} />}
      </Panel>
    </Dock>
  )
}
