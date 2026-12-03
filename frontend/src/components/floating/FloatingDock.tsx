import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import type { HelpAction } from '../../domain/help'
import { MOBILE, theme as t } from '../../theme/tokens'
import { gsap, prefersReducedMotion, useGSAP } from '../screen/motion'
import { Fab } from './Fab'
import { HelpChat } from './HelpChat'
import { MethodologyPanel } from './MethodologyPanel'
import { useHelpChat } from './useHelpChat'

export type DockPanel = 'method' | 'help'

const Dock = styled.div.attrs({ className: 'floatingDock' })`
  position: fixed;
  right: 24px;
  bottom: 22px;
  z-index: 30;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 14px;
  pointer-events: none;
  ${MOBILE} { right: 16px; bottom: 16px; }
`
const Buttons = styled.div`
  display: flex;
  gap: 12px;
  ${MOBILE} { &[data-hidden='true'] { display: none; } }
`
const Panel = styled.div<{ $wide: boolean }>`
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  width: min(${(p) => (p.$wide ? 520 : 400)}px, calc(100vw - 48px));
  max-height: ${(p) => (p.$wide ? 'min(calc(100dvh - 130px), max(640px, 72dvh))' : 'min(640px, calc(100dvh - 130px))')};
  min-height: ${(p) => (p.$wide ? 'min(560px, calc(100dvh - 130px))' : 'auto')};
  border-radius: 18px;
  background: ${t.color.surface};
  border: 1px solid ${t.color.border};
  box-shadow: 0 24px 60px rgba(10, 30, 28, 0.22), 0 2px 6px rgba(10, 30, 28, 0.08);
  overflow: hidden;
  transform-origin: bottom right;
  ${MOBILE} {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    width: auto;
    max-height: 86dvh;
    min-height: auto;
    border-radius: 20px 20px 0 0;
    border-bottom: 0;
    transform-origin: bottom center;
    padding-bottom: env(safe-area-inset-bottom);
  }
`
const Backdrop = styled.div`
  display: none;
  ${MOBILE} {
    display: block;
    position: fixed;
    inset: 0;
    background: rgba(10, 22, 22, 0.45);
    pointer-events: auto;
  }
`
const mobile = () => window.matchMedia('(max-width: 720px)').matches

export function FloatingDock() {
  const [shown, setShown] = useState<DockPanel | null>(null)
  const dockRef = useRef<HTMLDivElement>(null)
  const closing = useRef(false)
  const chat = useHelpChat()
  const navigate = useNavigate()

  useGSAP(
    () => {
      if (!shown || prefersReducedMotion()) return
      const isMobile = mobile()
      gsap.fromTo(
        '[data-panel]',
        isMobile ? { yPercent: 100 } : { autoAlpha: 0, y: 18, scale: 0.94 },
        { autoAlpha: 1, y: 0, yPercent: 0, scale: 1, duration: isMobile ? 0.42 : 0.38, ease: 'power3.out' },
      )
      gsap.fromTo('[data-backdrop]', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 })
      gsap.from('[data-panel-item], [data-msg]', { autoAlpha: 0, y: 10, duration: 0.35, stagger: 0.05, delay: 0.12, ease: 'power2.out' })
    },
    { dependencies: [shown], scope: dockRef },
  )

  const hide = (then: () => void) => {
    const panel = dockRef.current?.querySelector('[data-panel]')
    const backdrop = dockRef.current?.querySelector('[data-backdrop]')
    if (!panel || prefersReducedMotion()) return then()
    if (closing.current) return
    closing.current = true
    const isMobile = mobile()
    if (backdrop) gsap.to(backdrop, { autoAlpha: 0, duration: 0.2 })
    gsap.to(panel, {
      ...(isMobile ? { yPercent: 100 } : { autoAlpha: 0, y: 12, scale: 0.96 }),
      duration: 0.22,
      ease: 'power2.in',
      onComplete: () => {
        closing.current = false
        then()
      },
    })
  }

  const close = () => hide(() => setShown(null))
  const toggle = (panel: DockPanel) => {
    if (shown === panel) close()
    else if (shown) hide(() => setShown(panel))
    else setShown(panel)
  }

  useEffect(() => {
    if (!shown) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (!mobile() && dockRef.current && !dockRef.current.contains(target) && !(target as Element).closest?.('dialog')) close()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  })

  const onAction = (action: HelpAction) => {
    if (action.kind === 'panel') return toggle(action.panel)
    if (action.kind === 'route') {
      navigate(action.to)
      if (mobile()) close()
    }
  }

  return (
    <Dock ref={dockRef}>
      {shown && <Backdrop data-backdrop onClick={close} />}
      {shown && (
        <Panel data-panel $wide={shown === 'help'} role="dialog" aria-labelledby={`panel-${shown}-title`}>
          {shown === 'method' ? <MethodologyPanel onClose={close} /> : <HelpChat chat={chat} onClose={close} onAction={onAction} />}
        </Panel>
      )}
      <Buttons data-hidden={!!shown}>
        <Fab icon="calculator" label="Como a fila é calculada" active={shown === 'method'} hideTip={!!shown} onClick={() => toggle('method')} />
        <Fab icon="chat" tone="primary" label="Ajuda: como usar o Ruma" active={shown === 'help'} hideTip={!!shown} onClick={() => toggle('help')} />
      </Buttons>
    </Dock>
  )
}
