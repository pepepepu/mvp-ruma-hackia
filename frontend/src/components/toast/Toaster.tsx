import { useEffect, useRef } from 'react'
import styled from 'styled-components'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { MOBILE, t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'
import type { ToastItem, ToastKind } from './context'

const TONE: Record<ToastKind, { icon: IconName; color: string; label: string }> = {
  success: { icon: 'tick', color: t.c.onInk, label: 'Sucesso' },
  error: { icon: 'alert', color: t.c.accent, label: 'Erro' },
  warning: { icon: 'alert', color: t.c.accent, label: 'Atenção' },
  info: { icon: 'info', color: t.c.onInk, label: 'Informação' },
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
/** Aviso em grafite: o mesmo alto contraste do estado ativo e dos tooltips. */
const Card = styled.div<{ $color: string }>`
  position: relative;
  display: grid;
  grid-template-columns: 36px 1fr 30px;
  gap: 12px;
  align-items: start;
  padding: 14px 12px 16px 14px;
  border-radius: 20px;
  background: ${t.c.ink};
  color: ${t.c.onInk};
  box-shadow: ${t.shadow.float};
  overflow: hidden;
  pointer-events: auto;
  .badge { display: grid; place-items: center; width: 36px; height: 36px; border-radius: ${t.radius.pill}; background: color-mix(in srgb, ${t.c.onInk} 12%, transparent); color: ${(p) => p.$color}; }
  strong { display: block; margin-top: 1px; font-size: 14px; font-weight: 600; line-height: 1.35; }
  p { margin: 3px 0 0; font-size: 13px; line-height: 1.45; opacity: 0.72; }
  button { display: grid; place-items: center; width: 30px; height: 30px; border-radius: ${t.radius.pill}; color: inherit; opacity: 0.6; }
  button:hover { opacity: 1; background: color-mix(in srgb, ${t.c.onInk} 12%, transparent); }
  .bar { position: absolute; left: 18px; right: 18px; bottom: 7px; height: 2px; border-radius: 2px; background: ${(p) => p.$color}; transform-origin: left; opacity: 0.55; }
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
      if (!prefersReducedMotion()) gsap.from(el, { y: -14, scale: 0.96, autoAlpha: 0, duration: 0.45, ease: 'power3.out' })
      timeline.current = gsap.timeline({ onComplete: () => closeRef.current() }).fromTo(el.querySelector('.bar'), { scaleX: 1 }, { scaleX: 0, duration: item.duration / 1000, ease: 'none' })
    },
    { scope: ref },
  )

  return (
    <Card
      ref={ref}
      role={item.kind === 'error' ? 'alert' : 'status'}
      $color={tone.color}
      onMouseEnter={() => timeline.current?.pause()}
      onMouseLeave={() => timeline.current?.resume()}
    >
      <span className="badge"><Icon name={tone.icon} size={18} weight="bold" /></span>
      <div>
        <strong>{item.title}</strong>
        {item.description && <p>{item.description}</p>}
      </div>
      <button type="button" aria-label={'Fechar ' + tone.label.toLowerCase()} onClick={close}><Icon name="close" size={15} /></button>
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
