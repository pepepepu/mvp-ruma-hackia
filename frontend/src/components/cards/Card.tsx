import type { ReactNode } from 'react'
import styled from 'styled-components'
import { MOBILE, theme as t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'
import { InfoTip } from '../InfoTip'

export type CardPadding = 'none' | 'sm' | 'md'

export interface CardProps {
  title?: ReactNode
  subtitle?: ReactNode
  eyebrow?: ReactNode
  /** Explicação longa do card: aparece num tooltip ao lado do título. */
  info?: ReactNode
  actions?: ReactNode
  toolbar?: ReactNode
  footer?: ReactNode
  padding?: CardPadding
  headerTone?: 'plain' | 'tint'
  state?: ReactNode
  id?: string
  className?: string
  reveal?: boolean
  /** Ocupa a altura do pai; o corpo rola por dentro (usado em telas de 100dvh). */
  fill?: boolean
  children?: ReactNode
}

const pad = { none: '0', sm: '14px 16px', md: '18px 20px 20px' }

const Root = styled.section<{ $fill: boolean }>`
  min-width: 0;
  ${(p) => p.$fill && 'height: 100%; min-height: 0;'}
  display: flex;
  flex-direction: column;
  background: ${t.color.surface};
  border: 1px solid ${t.color.border};
  border-radius: ${t.radius.md};
  box-shadow: ${t.shadow.card};
  overflow: hidden;
`
const Head = styled.header<{ $tone: 'plain' | 'tint'; $flush: boolean }>`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 20px ${(p) => (p.$tone === 'tint' || p.$flush ? '16px' : '4px')};
  background: ${(p) => (p.$tone === 'tint' ? t.color.surfaceAlt : 'transparent')};
  border-bottom: ${(p) => (p.$tone === 'tint' ? `1px solid ${t.color.borderSoft}` : '0')};
  .eyebrow { font-size: 10.5px; font-weight: 700; letter-spacing: 0.13em; text-transform: uppercase; color: ${t.color.muted}; margin-bottom: 4px; }
  h2 { display: flex; align-items: center; gap: 4px; margin: 0; font-size: 17px; letter-spacing: -0.03em; color: ${t.color.text}; }
  .subtitle { margin: 4px 0 0; font-size: 13px; color: ${t.color.muted}; }
  .right { display: flex; align-items: center; gap: 8px; color: ${t.color.subtle}; flex-shrink: 0; }
  ${MOBILE} { padding-inline: 16px; }
`
const Toolbar = styled.div`
  display: flex;
  gap: 10px;
  padding: 12px 20px 16px;
  /* Busca e filtros sempre numa linha só, como em todas as tabelas. */
  > * { flex: 0 1 auto; min-width: 0; }
  > :first-child { flex: 1 1 0; min-width: 160px; }
  ${MOBILE} { padding-inline: 16px; flex-wrap: wrap; > * { flex: 1 1 160px; } }
`
const Body = styled.div<{ $pad: CardPadding; $fill: boolean }>`
  flex: 1;
  min-width: 0;
  ${(p) => p.$fill && 'min-height: 0; display: flex; flex-direction: column; overflow: hidden;'}
  padding: ${(p) => pad[p.$pad]};
`
const Footer = styled.footer`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 18px;
  border-top: 1px solid ${t.color.borderSoft};
  font-size: 12.5px;
  color: ${t.color.muted};
`
export function Card({ title, subtitle, eyebrow, info, actions, toolbar, footer, padding = 'md', headerTone = 'plain', state, id, className, reveal = true, fill = false, children }: CardProps) {
  const hasHead = title || eyebrow || actions
  return (
    <Root id={id} className={className} $fill={fill} data-reveal={reveal || undefined}>
      {hasHead && (
        <Head $tone={headerTone} $flush={padding === 'none' && !toolbar}>
          <div>
            {eyebrow && <div className="eyebrow">{eyebrow}</div>}
            {title && <h2>{title}{info && <InfoTip label={typeof title === 'string' ? `Sobre: ${title}` : undefined}>{info}</InfoTip>}</h2>}
            {subtitle && <p className="subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="right">{actions}</div>}
        </Head>
      )}
      {toolbar && <Toolbar>{toolbar}</Toolbar>}
      <Body $pad={state ? 'md' : padding} $fill={fill}>{state ?? children}</Body>
      {footer && <Footer>{footer}</Footer>}
    </Root>
  )
}

const Message = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 28px 12px;
  text-align: center;
  color: ${t.color.primaryText};
  font-size: 14px;
  svg { opacity: 0.85; }
`
export function CardMessage({ icon = 'eye', children }: { icon?: IconName; children: ReactNode }) {
  return (
    <Message>
      <Icon name={icon} size={24} weight="duotone" className="" />
      <div>{children}</div>
    </Message>
  )
}
