import { useRef, type ReactNode } from 'react'
import styled from 'styled-components'
import { MOBILE, theme as t } from '../../theme/tokens'
import { InfoTip } from '../InfoTip'
import { gsap, MOTION, prefersReducedMotion, useGSAP } from './motion'
import { RefreshButton } from './RefreshButton'
import { ErrorState, LoadingState } from './ScreenState'

export type ScreenStatus = 'ready' | 'loading' | 'error'

export interface MainScreenTemplateProps {
  title: string
  /** Contexto curto (operadora · mês). Explicações longas vão em `info`. */
  subtitle?: ReactNode
  /** Explicação da tela: aparece num tooltip ao lado do título. */
  info?: ReactNode
  actions?: ReactNode
  onRefresh?: () => unknown | Promise<unknown>
  updatedAt?: Date | null
  status?: ScreenStatus
  error?: ReactNode
  empty?: ReactNode
  /** Tela limitada à altura da janela (100dvh): o conteúdo rola por dentro dos cards. */
  fit?: boolean
  children?: ReactNode
}

const Root = styled.div<{ $fit: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-height: calc(100dvh - var(--screen-pt, 24px) - var(--screen-pb, 38px));
  ${(p) => p.$fit && `
    @media (min-width: 961px) {
      height: calc(100dvh - var(--screen-pt, 24px) - var(--screen-pb, 38px));
      min-height: 560px;
      > [data-body] { min-height: 0; }
    }
  `}
  ${MOBILE} { min-height: calc(100dvh - 56px - var(--screen-pt, 13px) - 13px); }
`
const Header = styled.header`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px 24px;
  flex-wrap: wrap;
  padding: 2px 0 0;
`
const TitleBlock = styled.div`
  min-width: 0;
  h1 {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    font-size: clamp(26px, 2.2vw, 34px);
    line-height: 1.15;
    letter-spacing: -0.045em;
    color: ${t.color.text};
  }
  .subtitle { margin: 6px 0 0; font-size: 14px; color: ${t.color.muted}; }
`
const Tools = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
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

export function MainScreenTemplate({ title, subtitle, info, actions, onRefresh, updatedAt, status = 'ready', error, empty, fit = false, children }: MainScreenTemplateProps) {
  const body = useRef<HTMLDivElement>(null)

  // Surgimento dos cards: cada card de primeiro nível (data-reveal) sobe e aparece, em sequência curta.
  // fromTo com fim explícito: se os dados recarregarem no meio, nada fica "congelado" semitransparente.
  useGSAP(
    () => {
      if (prefersReducedMotion() || !body.current) return
      const items = gsap.utils.selector(body)('[data-reveal]').filter((el) => !el.parentElement?.closest('[data-reveal]'))
      if (!items.length) return
      gsap.fromTo(
        items,
        { autoAlpha: 0, y: MOTION.distance },
        { autoAlpha: 1, y: 0, duration: MOTION.enter, ease: MOTION.ease, stagger: MOTION.stagger, overwrite: true, clearProps: 'transform' },
      )
    },
    { scope: body, dependencies: [status, !!empty] },
  )

  let content: ReactNode = children
  if (status === 'loading') content = <LoadingState />
  else if (status === 'error')
    content = <ErrorState description={error} actions={onRefresh && <RefreshButton onRefresh={onRefresh} label="Tentar de novo" />} />
  else if (empty) content = empty

  return (
    <Root $fit={fit}>
      <Header>
        <TitleBlock>
          <h1>{title}{info && <InfoTip label={`Sobre: ${title}`}>{info}</InfoTip>}</h1>
          {subtitle && <p className="subtitle">{subtitle}</p>}
        </TitleBlock>
        {(actions || onRefresh) && (
          <Tools>
            {actions}
            {onRefresh && <RefreshButton onRefresh={onRefresh} label={updatedAt ? `Atualizar (última vez às ${time(updatedAt)})` : 'Atualizar'} />}
          </Tools>
        )}
      </Header>
      <Body ref={body} data-body aria-busy={status === 'loading'}>
        {content}
      </Body>
    </Root>
  )
}
