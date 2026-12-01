import { useRef } from 'react'
import { Link } from 'react-router-dom'
import styled, { css } from 'styled-components'
import { monthShort } from '../../domain/format'
import { useRuma } from '../../state/useRuma'
import { MOBILE, theme as t } from '../../theme/tokens'
import { Icon } from '../Icon'
import { gsap, prefersReducedMotion, useGSAP } from '../screen/motion'

const Pill = styled(Link)<{ $empty: boolean; $compact: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 9px;
  max-width: min(420px, 100%);
  height: 38px;
  padding: 0 14px 0 12px;
  border-radius: ${t.radius.pill};
  font: 600 13px/1 ${t.font};
  text-decoration: none;
  white-space: nowrap;
  backdrop-filter: blur(10px);
  transition: border-color 0.2s ease, transform 0.2s ease;
  ${(p) =>
    p.$empty
      ? css`
          color: ${t.color.amber};
          background: color-mix(in srgb, ${t.color.amberSoft} 88%, transparent);
          border: 1px solid color-mix(in srgb, ${t.color.amber} 35%, transparent);
        `
      : css`
          color: ${t.color.primaryText};
          background: color-mix(in srgb, ${t.color.surface} 88%, transparent);
          border: 1px solid ${t.color.border};
        `}
  &:hover { border-color: ${(p) => (p.$empty ? t.color.amber : t.color.primaryBorder)}; }
  &:focus-visible { outline: 3px solid ${t.color.focus}; outline-offset: 2px; }
  .dot { position: relative; width: 8px; height: 8px; border-radius: 50%; background: currentColor; flex: none; }
  .text { overflow: hidden; text-overflow: ellipsis; }
  .muted { color: ${t.color.muted}; font-weight: 500; }
  ${(p) =>
    p.$compact &&
    css`
      height: 32px;
      padding: 0 11px 0 10px;
      font-size: 12px;
      gap: 7px;
      max-width: calc(100vw - 150px);
    `}
`
const Corner = styled.div.attrs({ className: "dataStatus" })`
  position: fixed;
  top: 16px;
  right: 24px;
  z-index: 20;
  max-width: calc(100vw - 48px);
  ${MOBILE} { display: none; }
`
export interface DataStatusProps {
  placement?: 'corner' | 'inline'
}

export function DataStatus({ placement = 'corner' }: DataStatusProps) {
  const { hasData, summary, settings, period, status } = useRuma()
  const ref = useRef<HTMLSpanElement>(null)
  const empty = !hasData || !period
  const compact = placement === 'inline'

  useGSAP(
    () => {
      if (!ref.current || prefersReducedMotion()) return
      gsap.from(ref.current, { autoAlpha: 0, y: -8, duration: 0.45, ease: 'power2.out' })
      if (empty) {
        const ring = ref.current!.querySelector('.ring')
        if (ring) gsap.fromTo(ring, { scale: 0.6, autoAlpha: 0.7 }, { scale: 2.2, autoAlpha: 0, duration: 1.8, ease: 'power1.out', repeat: -1, repeatDelay: 0.6 })
      }
    },
    { dependencies: [empty, settings.operator, period, status], scope: ref, revertOnUpdate: true },
  )

  if (status !== 'ready') return null

  const content = (
    <span ref={ref} style={{ display: 'inline-flex', minWidth: 0 }}>
      <Pill to="/dados" $empty={empty} $compact={compact} title={empty ? 'Importar dados da ANP' : 'Ver dados no servidor'}>
        {empty ? (
          <>
            <span className="dot"><Ring className="ring" /></span>
            <span className="text">Nenhum dado no servidor</span>
          </>
        ) : (
          <>
            <Icon name="data" size={compact ? 15 : 16} className="" />
            <span className="text">
              {settings.operator}
              <span className="muted"> · {monthShort(period!)} · {(summary?.totals.wells ?? 0).toLocaleString('pt-BR')} poços</span>
            </span>
          </>
        )}
      </Pill>
    </span>
  )
  return placement === 'corner' ? <Corner>{content}</Corner> : content
}

const Ring = styled.span`
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  border: 2px solid currentColor;
  opacity: 0;
`
