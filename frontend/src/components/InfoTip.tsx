import { useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import styled from 'styled-components'
import { theme as t } from '../theme/tokens'
import { Icon } from './Icon'

const Trigger = styled.button`
  display: inline-grid;
  place-items: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: ${t.color.subtle};
  vertical-align: middle;
  cursor: help;
  &:hover, &:focus-visible { color: ${t.color.primaryText}; background: ${t.color.tint}; }
  &:focus-visible { outline: 2px solid ${t.color.focus}; outline-offset: 1px; }
`
const Bubble = styled.div`
  position: fixed;
  z-index: 1000;
  width: max-content;
  max-width: min(340px, calc(100vw - 16px));
  padding: 10px 12px;
  border-radius: ${t.radius.sm};
  background: ${t.color.surface};
  border: 1px solid ${t.color.border};
  box-shadow: ${t.shadow.raised};
  color: ${t.color.text};
  font-size: 12.5px;
  font-weight: 400;
  line-height: 1.5;
  letter-spacing: 0;
  text-transform: none;
  white-space: normal;
  text-align: left;
  pointer-events: none;
  p { margin: 0; }
  p + p { margin-top: 6px; }
`

/** Ícone "?" que mostra a explicação ao passar o mouse ou focar. Mantém a tela limpa sem perder o texto. */
export function InfoTip({ children, label = 'Saiba mais' }: { children: ReactNode; label?: string }) {
  const id = useId()
  const ref = useRef<HTMLButtonElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean } | null>(null)

  const show = () => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const width = Math.min(340, innerWidth - 16)
    const left = Math.max(8, Math.min(r.left - 10, innerWidth - width - 8))
    const above = r.bottom + 168 > innerHeight && r.top > 200
    setPos({ top: above ? r.top - 8 : r.bottom + 8, left, above })
  }
  const hide = () => setPos(null)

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
        onClick={(e) => { e.stopPropagation(); if (pos) hide(); else show() }}
        onKeyDown={(e) => e.key === 'Escape' && hide()}
      >
        <Icon name="question" size={15} weight="bold" className="" />
      </Trigger>
      {pos &&
        createPortal(
          <Bubble id={id} role="tooltip" style={{ top: pos.top, left: pos.left, transform: pos.above ? 'translateY(-100%)' : undefined }}>
            {children}
          </Bubble>,
          document.body,
        )}
    </>
  )
}
