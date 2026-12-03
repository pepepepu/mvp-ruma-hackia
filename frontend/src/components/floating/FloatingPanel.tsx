import type { ReactNode } from 'react'
import styled from 'styled-components'
import { theme as t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'

export interface FloatingPanelProps {
  icon: IconName
  title: string
  subtitle?: ReactNode
  onClose: () => void
  footer?: ReactNode
  children: ReactNode
  titleId?: string
}

const Head = styled.header`
  flex: none;
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 18px 16px 18px 18px;
  color: #fff;
  background: linear-gradient(135deg, ${t.color.hero} 0%, color-mix(in srgb, ${t.color.primary} 75%, ${t.color.hero}) 100%);
  overflow: hidden;
  &::after {
    content: '';
    position: absolute;
    z-index: -1;
    right: -40px;
    top: -60px;
    width: 180px;
    height: 180px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(143, 214, 202, 0.35), transparent 70%);
  }
  .badge { display: grid; place-items: center; width: 42px; height: 42px; border-radius: 12px; background: rgba(255, 255, 255, 0.14); border: 1px solid rgba(255, 255, 255, 0.18); flex: none; }
  .text { flex: 1; min-width: 0; }
  h2 { margin: 0; font-size: 16.5px; letter-spacing: -0.02em; }
  p { margin: 2px 0 0; font-size: 12.5px; color: ${t.color.heroText}; }
  button { display: grid; place-items: center; width: 36px; height: 36px; padding: 0; border-radius: 10px; border: 0; background: transparent; color: #fff; opacity: 0.8; }
  button:hover { opacity: 1; background: rgba(255, 255, 255, 0.12); }
`
const Body = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
`
const Foot = styled.footer`
  flex: none;
  padding: 12px 14px 14px;
  border-top: 1px solid ${t.color.borderSoft};
  background: ${t.color.surface};
`
export function FloatingPanel({ icon, title, subtitle, onClose, footer, children, titleId }: FloatingPanelProps) {
  return (
    <>
      <Head>
        <span className="badge"><Icon name={icon} size={22} weight="duotone" className="" /></span>
        <div className="text">
          <h2 id={titleId}>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <button type="button" aria-label="Fechar" onClick={onClose}><Icon name="close" size={18} className="" /></button>
      </Head>
      <Body data-panel-body>{children}</Body>
      {footer && <Foot>{footer}</Foot>}
    </>
  )
}
