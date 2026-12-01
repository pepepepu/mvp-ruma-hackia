import { useEffect, useRef } from 'react'
import styled from 'styled-components'
import { MOBILE, theme as t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'
import { gsap, prefersReducedMotion, useGSAP } from '../screen/motion'
import type { ToastItem, ToastKind } from './context'

const TONE: Record<ToastKind, { icon: IconName; color: string; soft: string; label: string }> = {
  success: { icon: 'check', color: t.color.primary, soft: t.color.primarySoft, label: 'Sucesso' },
  error: { icon: 'alert', color: t.color.danger, soft: t.color.dangerSoft, label: 'Erro' },
  warning: { icon: 'alert', color: t.color.amber, soft: t.color.amberSoft, label: 'Atenção' },
  info: { icon: 'info', color: t.color.primaryText, soft: t.color.tint, label: 'Informação' },
}

const Stack = styled.section.attrs({ className: 'toaster' })`
  position: fixed;
  top: 70px;
  right: 24px;
  z-index: 60;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: min(380px, calc(100vw - 32px));
  pointer-events: none;
  ${MOBILE} { top: 64px; right: 16px; }
`
const Card = styled.div<{ $color: string; $soft: string }>`
  position: relative;
  display: grid;
  grid-template-columns: 38px 1fr 30px;
  gap: 12px;
  align-items: start;
  padding: 14px 12px 16px 14px;
  border-radius: 14px;
  background: ${t.color.surface};
  border: 1px solid ${t.color.border};
  box-shadow: 0 18px 40px rgba(10, 30, 28, 0.16), 0 2px 6px rgba(10, 30, 28, 0.06);
  overflow: hidden;
  pointer-events: auto;
  .badge { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 11px; background: ${(p) => p.$soft}; color: ${(p) => p.$color}; }
  strong { display: block; margin-top: 1px; font-size: 14px; color: ${t.color.text}; line-height: 1.35; }
  p { margin: 3px 0 0; font-size: 13px; line-height: 1.45; color: ${t.color.muted}; }
  button { display: grid; place-items: center; width: 30px; height: 30px; padding: 0; border: 0; border-radius: 8px; background: transparent; color: ${t.color.subtle}; }
  button:hover { background: ${t.color.tint}; color: ${t.color.text}; }
  .bar { position: absolute; left: 0; bottom: 0; height: 3px; width: 100%; background: ${(p) => p.$color}; transform-origin: left; opacity: 0.7; }
`
function Toast({ item, onDismiss }: { item: ToastItem; onDismiss: (id: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const timeline = useRef<gsap.core.Timeline | null>(null)
  const tone = TONE[item.kind]

  const close = () => {
    const el = ref.current
    if (!el || prefersReducedMotion()) return onDismiss(item.id)
    timeline.current?.kill()
    gsap.to(el, { x: 24, autoAlpha: 0, height: 0, marginTop: -10, paddingTop: 0, paddingBottom: 0, duration: 0.3, ease: 'power2.in', onComplete: () => onDismiss(item.id) })
  }
  const closeRef = useRef(close)
  useEffect(() => {
    closeRef.current = close
  })

  useGSAP(
    () => {
      const el = ref.current!
      if (!prefersReducedMotion()) gsap.from(el, { x: 40, autoAlpha: 0, duration: 0.42, ease: 'power3.out' })
      timeline.current = gsap.timeline({ onComplete: () => closeRef.current() }).fromTo(el.querySelector('.bar'), { scaleX: 1 }, { scaleX: 0, duration: item.duration / 1000, ease: 'none' })
    },
    { scope: ref },
  )

  return (
    <Card
      ref={ref}
      role={item.kind === 'error' ? 'alert' : 'status'}
      $color={tone.color}
      $soft={tone.soft}
      onMouseEnter={() => timeline.current?.pause()}
      onMouseLeave={() => timeline.current?.resume()}
    >
      <span className="badge"><Icon name={tone.icon} size={20} weight="duotone" className="" /></span>
      <div>
        <strong>{item.title}</strong>
        {item.description && <p>{item.description}</p>}
      </div>
      <button type="button" aria-label={'Fechar ' + tone.label.toLowerCase()} onClick={close}><Icon name="close" size={16} className="" /></button>
      <span className="bar" aria-hidden />
    </Card>
  )
}

export function Toaster({ items, onDismiss }: { items: ToastItem[]; onDismiss: (id: number) => void }) {
  return (
    <Stack aria-live="polite" aria-label="Notificações">
      {items.map((item) => <Toast key={item.id} item={item} onDismiss={onDismiss} />)}
    </Stack>
  )
}
