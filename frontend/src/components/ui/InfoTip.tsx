import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import styled from 'styled-components'
import { gsap, prefersReducedMotion } from '../../motion'
import { t } from '../../theme/tokens'
import { Icon } from '../Icon'

const Trigger = styled.button`
  display: inline-grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: ${t.radius.pill};
  color: ${t.c.subtle};
  vertical-align: middle;
  cursor: help;
  transition: color 0.2s ease, background 0.2s ease;
  &:hover, &:focus-visible { color: ${t.c.text}; background: ${t.c.sunken}; }
`
/** Tooltip em grafite profundo: alto contraste, como o estado ativo. */
export const Bubble = styled.div`
  position: fixed;
  z-index: 1000;
  width: max-content;
  max-width: min(320px, calc(100vw - 16px));
  padding: 10px 14px;
  border-radius: 14px;
  background: ${t.c.ink};
  color: ${t.c.onInk};
  box-shadow: ${t.shadow.float};
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.5;
  letter-spacing: 0;
  text-transform: none;
  white-space: normal;
  text-align: left;
  pointer-events: none;
  p { margin: 0; }
  p + p { margin-top: 6px; }
`

/** Ícone "?" que abre a explicação ao passar o mouse, focar ou tocar. */
export function InfoTip({ children, label = 'Saiba mais' }: { children: ReactNode; label?: string }) {
  const id = useId()
  const ref = useRef<HTMLButtonElement>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean } | null>(null)

  const show = () => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const width = Math.min(320, innerWidth - 16)
    const left = Math.max(8, Math.min(r.left - 12, innerWidth - width - 8))
    const above = r.bottom + 160 > innerHeight && r.top > 180
    setPos({ top: above ? r.top - 8 : r.bottom + 8, left, above })
  }
  const hide = () => setPos(null)

  useLayoutEffect(() => {
    if (!pos || !bubble.current || prefersReducedMotion()) return
    gsap.fromTo(bubble.current, { autoAlpha: 0, y: pos.above ? 4 : -4 }, { autoAlpha: 1, y: 0, duration: 0.18, ease: 'power2.out' })
  }, [pos])

  return (
    <>
      <Trigger
        ref={ref}
        type="button"
        aria-label={label}
        aria-describedby={pos ? id : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={(e) => {
          e.stopPropagation()
          if (pos) hide()
          else show()
        }}
        onKeyDown={(e) => e.key === 'Escape' && hide()}
      >
        <Icon name="question" size={15} weight="bold" />
      </Trigger>
      {pos &&
        createPortal(
          <Bubble ref={bubble} id={id} role="tooltip" style={{ top: pos.top, left: pos.left, translate: pos.above ? '0 -100%' : undefined }}>
            {children}
          </Bubble>,
          document.body,
        )}
    </>
  )
}
