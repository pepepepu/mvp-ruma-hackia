import { useRef, type ReactNode } from 'react'
import styled, { css } from 'styled-components'
import campo from '../../assets/campo.png'
import { MOBILE, theme as t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'
import { gsap, MOTION, prefersReducedMotion, useGSAP } from './motion'
import { RefreshButton } from './RefreshButton'
import { ErrorState, LoadingState } from './ScreenState'

export type ScreenStatus = 'ready' | 'loading' | 'error'

export interface MainScreenTemplateProps {
  title: string
  subtitle?: ReactNode
  eyebrow?: string
  icon?: IconName
  variant?: 'default' | 'hero'
  actions?: ReactNode
  onRefresh?: () => unknown | Promise<unknown>
  updatedAt?: Date | null
  status?: ScreenStatus
  error?: ReactNode
  empty?: ReactNode
  children?: ReactNode
}

const Root = styled.div`
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-height: calc(100dvh - var(--screen-pt, 24px) - var(--screen-pb, 38px));
  ${MOBILE} { min-height: calc(100dvh - 56px - var(--screen-pt, 13px) - 13px); }
`
const Header = styled.header<{ $hero: boolean }>`
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px 24px;
  flex-wrap: wrap;
  padding: 6px 0 4px;

  ${(p) =>
    p.$hero &&
    css`
      min-height: 150px;
      padding: 26px 28px;
      border-radius: ${t.radius.lg};
      background: ${t.color.hero};
      color: #fff;
      overflow: hidden;
      &::after {
        content: '';
        position: absolute;
        inset: 0 0 0 48%;
        z-index: -1;
        background: url(${campo}) right center / auto 112% no-repeat;
        opacity: 0.95;
        ${MOBILE} { inset: 0 0 0 55%; opacity: 0.3; }
      }
    `}
  ${MOBILE} { padding: ${(p) => (p.$hero ? '20px 18px' : '2px 0')}; }
`
const TitleBlock = styled.div<{ $hero: boolean }>`
  min-width: 0;
  .eyebrow {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.13em;
    text-transform: uppercase;
    color: ${(p) => (p.$hero ? t.color.heroEyebrow : t.color.primaryText)};
  }
  h1 {
    margin: 8px 0 0;
    font-size: clamp(28px, 2.5vw, 40px);
    line-height: 1.15;
    letter-spacing: -0.045em;
    color: ${(p) => (p.$hero ? '#fff' : t.color.primaryText)};
  }
  .subtitle {
    margin: 8px 0 0;
    font-size: 14px;
    color: ${(p) => (p.$hero ? t.color.heroText : t.color.muted)};
  }
`
const Tools = styled.div<{ $hero: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  .group { display: flex; gap: 8px; flex-wrap: wrap; }
  .updated {
    font-size: 12px;
    margin-right: 4px;
    color: ${(p) => (p.$hero ? t.color.heroText : t.color.subtle)};
  }
  ${MOBILE} { width: 100%; }
`
const Body = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
`
const time = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

export function MainScreenTemplate({
  title,
  subtitle,
  eyebrow,
  icon,
  variant = 'default',
  actions,
  onRefresh,
  updatedAt,
  status = 'ready',
  error,
  empty,
  children,
}: MainScreenTemplateProps) {
  const root = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const hero = variant === 'hero'

  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      const q = gsap.utils.selector(root)
      const tl = gsap.timeline({ defaults: { ease: MOTION.ease, duration: MOTION.enter } })
      if (q('[data-head]').length) tl.from(q('[data-head]'), { autoAlpha: 0, y: MOTION.distance, stagger: MOTION.stagger })
      if (q('[data-tool]').length) tl.from(q('[data-tool]'), { autoAlpha: 0, y: 6, stagger: 0.04, duration: 0.35 }, 0.1)
    },
    { scope: root },
  )

  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      const items = gsap.utils.selector(body)('[data-reveal]').filter((el) => !el.parentElement?.closest('[data-reveal]'))
      if (!items.length) return
      gsap.from(items, { autoAlpha: 0, y: MOTION.distance, duration: MOTION.enter, ease: MOTION.ease, stagger: MOTION.stagger, delay: 0.12 })
    },
    { scope: body, dependencies: [status, !!empty] },
  )

  let content: ReactNode = children
  if (status === 'loading') content = <LoadingState />
  else if (status === 'error')
    content = <ErrorState description={error} actions={onRefresh && <RefreshButton onRefresh={onRefresh} label="Tentar de novo" />} />
  else if (empty) content = empty

  return (
    <Root ref={root}>
      <Header $hero={hero}>
        <TitleBlock $hero={hero}>
          {(eyebrow || icon) && (
            <div className="eyebrow" data-head>
              {icon && <Icon name={icon} size={15} weight="bold" className="" />}
              {eyebrow}
            </div>
          )}
          <h1 data-head>{title}</h1>
          {subtitle && <p className="subtitle" data-head>{subtitle}</p>}
        </TitleBlock>
        {(actions || onRefresh || updatedAt) && (
          <Tools $hero={hero}>
            {updatedAt && <span className="updated" data-tool>Atualizado às {time(updatedAt)}</span>}
            {actions && <div data-tool className="group">{actions}</div>}
            {onRefresh && (
              <span data-tool>
                <RefreshButton onRefresh={onRefresh} />
              </span>
            )}
          </Tools>
        )}
      </Header>
      <Body ref={body} aria-busy={status === 'loading'}>
        {content}
      </Body>
    </Root>
  )
}
