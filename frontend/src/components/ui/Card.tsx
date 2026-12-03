import type { ReactNode } from 'react'
import styled, { css } from 'styled-components'
import { MOBILE, t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'
import { IconTile } from './IconTile'
import { InfoTip } from './InfoTip'

export type CardTone = 'surface' | 'sunken' | 'bare'
export type CardPadding = 'none' | 'sm' | 'md' | 'lg'

export interface CardProps {
  title?: ReactNode
  subtitle?: ReactNode
  eyebrow?: ReactNode
  /** Ícone num quadrado arredondado ao lado do título. */
  icon?: IconName
  /** Explicação longa: tooltip ao lado do título. */
  info?: ReactNode
  actions?: ReactNode
  toolbar?: ReactNode
  footer?: ReactNode
  padding?: CardPadding
  tone?: CardTone
  /** Título grande, para o card principal da tela. */
  hero?: boolean
  /** Ocupa a altura do pai; o corpo rola por dentro. */
  fill?: boolean
  /** Altura máxima do corpo (px); o excedente rola por dentro do card. */
  maxBodyHeight?: number
  /** Acompanha a altura da linha do grid (definida pelos vizinhos) e rola por dentro. */
  scrollFill?: boolean
  id?: string
  className?: string
  reveal?: boolean
  children?: ReactNode
}

const PAD: Record<CardPadding, string> = { none: '0', sm: '18px', md: '24px', lg: '30px' }

const TONE: Record<CardTone, ReturnType<typeof css>> = {
  surface: css`background: ${t.c.surface}; box-shadow: ${t.shadow.card};`,
  sunken: css`background: ${t.c.sunken};`,
  bare: css`background: transparent;`,
}

const Root = styled.section<{ $tone: CardTone; $fill: boolean; $pad: CardPadding }>`
  --pad: ${(p) => (p.$tone === 'bare' ? '0px' : PAD[p.$pad === 'none' ? 'md' : p.$pad])};
  position: relative;
  min-width: 0;
  display: flex;
  flex-direction: column;
  border-radius: ${t.radius.card};
  ${(p) => TONE[p.$tone]}
  ${(p) => p.$fill && 'height: 100%; min-height: 0;'}
  overflow: ${(p) => (p.$tone === 'bare' ? 'visible' : 'hidden')};
  ${MOBILE} { --pad: ${(p) => (p.$tone === 'bare' ? '0px' : '18px')}; border-radius: 20px; }
`
const Head = styled.header<{ $hero: boolean }>`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding: var(--pad) var(--pad) 0;
  .lead { display: flex; align-items: center; gap: 14px; min-width: 0; }
  .eyebrow { margin-bottom: 4px; font-size: 12px; font-weight: 600; color: ${t.c.muted}; }
  h2 {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: ${(p) => (p.$hero ? 'clamp(30px, 3.2vw, 46px)' : '19px')};
    font-weight: ${(p) => (p.$hero ? 500 : 600)};
    line-height: 1.1;
    letter-spacing: ${(p) => (p.$hero ? '-0.045em' : '-0.025em')};
    color: ${t.c.text};
  }
  .subtitle { margin-top: ${(p) => (p.$hero ? '10px' : '4px')}; max-width: 62ch; font-size: ${(p) => (p.$hero ? '14.5px' : '13px')}; color: ${t.c.muted}; }
  .right { display: flex; align-items: center; gap: 8px; flex: none; }
  ${MOBILE} { flex-wrap: wrap; .right { width: 100%; } }
`
const Toolbar = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 18px var(--pad) 0;
  > * { min-width: 0; }
  > :first-child { flex: 1 1 200px; }
  ${MOBILE} { flex-wrap: wrap; > * { flex: 1 1 150px; } }
`
const Body = styled.div<{ $pad: CardPadding; $fill: boolean; $hasHead: boolean; $max?: number; $scrollFill?: boolean }>`
  flex: 1;
  min-width: 0;
  ${(p) =>
    p.$max &&
    css`
      max-height: ${p.$max}px;
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-width: thin;
      scrollbar-color: ${t.c.line} transparent;
      /* some suavemente na borda de baixo, indicando que há mais conteúdo */
      mask-image: linear-gradient(to bottom, #000 calc(100% - 28px), transparent);
      padding-bottom: calc(var(--pad) + 12px) !important;
    `}
  padding: ${(p) => (p.$pad === 'none' ? (p.$hasHead ? '16px 0 0' : '0') : `${p.$hasHead ? '20px' : 'var(--pad)'} var(--pad) var(--pad)`)};
  ${(p) => p.$fill && 'min-height: 0; display: flex; flex-direction: column; overflow: hidden;'}
  ${(p) =>
    p.$scrollFill &&
    css`
      /* não empurra a altura da linha: ocupa o que sobrar e rola */
      contain: size;
      min-height: 340px;
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-width: thin;
      scrollbar-color: ${t.c.line} transparent;
      mask-image: linear-gradient(to bottom, #000 calc(100% - 28px), transparent);
      padding-bottom: calc(var(--pad) + 12px) !important;
    `}
`
const Footer = styled.footer`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 16px var(--pad);
  border-top: 1px solid ${t.c.lineSoft};
  font-size: 12.5px;
  color: ${t.c.muted};
`

/** Card do grid bento: branco, cantos de 22px e sombra quase imperceptível. */
export function Card({ title, subtitle, eyebrow, icon, info, actions, toolbar, footer, padding = 'md', tone = 'surface', hero = false, fill = false, maxBodyHeight, scrollFill = false, id, className, reveal = true, children }: CardProps) {
  const hasHead = !!(title || eyebrow || actions)
  return (
    <Root id={id} className={className} $tone={tone} $fill={fill || scrollFill} $pad={padding} data-reveal={reveal || undefined}>
      {hasHead && (
        <Head $hero={hero}>
          <div className="lead">
            {icon && <IconTile icon={icon} size={hero ? 48 : 40} />}
            <div style={{ minWidth: 0 }}>
              {eyebrow && <div className="eyebrow">{eyebrow}</div>}
              {title && <h2 data-title>{title}{info && <InfoTip label={typeof title === 'string' ? `Sobre: ${title}` : undefined}>{info}</InfoTip>}</h2>}
              {subtitle && <p className="subtitle">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="right">{actions}</div>}
        </Head>
      )}
      {toolbar && <Toolbar>{toolbar}</Toolbar>}
      <Body $pad={padding} $fill={fill} $max={maxBodyHeight} $scrollFill={scrollFill} $hasHead={hasHead || !!toolbar}>{children}</Body>
      {footer && <Footer>{footer}</Footer>}
    </Root>
  )
}

const Message = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 32px 16px;
  text-align: center;
  color: ${t.c.muted};
  font-size: 13.5px;
  .ico { display: grid; place-items: center; width: 44px; height: 44px; border-radius: ${t.radius.pill}; background: ${t.c.sunken}; color: ${t.c.text2}; }
`
export function CardMessage({ icon = 'eye', children }: { icon?: IconName; children: ReactNode }) {
  return (
    <Message>
      <span className="ico"><Icon name={icon} size={20} /></span>
      <div>{children}</div>
    </Message>
  )
}
