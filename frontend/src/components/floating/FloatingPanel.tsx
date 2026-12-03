import type { ReactNode } from 'react'
import styled from 'styled-components'
import { t } from '../../theme/tokens'
import { type IconName } from '../Icon'
import { Button, IconTile } from '../ui'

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
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 20px 18px 16px 20px;
  border-bottom: 1px solid ${t.c.lineSoft};
  .text { flex: 1; min-width: 0; }
  h2 { font-size: 18px; font-weight: 600; letter-spacing: -0.03em; }
  p { margin-top: 2px; font-size: 12.5px; color: ${t.c.muted}; }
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
  border-top: 1px solid ${t.c.lineSoft};
`
export function FloatingPanel({ icon, title, subtitle, onClose, footer, children, titleId }: FloatingPanelProps) {
  return (
    <>
      <Head>
        <IconTile icon={icon} tone="ink" size={42} round />
        <div className="text">
          <h2 id={titleId}>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <Button variant="soft" icon="close" aria-label="Fechar" onClick={onClose} size="sm" />
      </Head>
      <Body data-panel-body>{children}</Body>
      {footer && <Foot>{footer}</Foot>}
    </>
  )
}
