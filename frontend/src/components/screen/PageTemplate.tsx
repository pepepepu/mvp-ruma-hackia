import { useRef, type ReactNode } from 'react'
import styled from 'styled-components'
import { gsap, MOTION, prefersReducedMotion, SplitText, useGSAP } from '../../motion'
import { MOBILE, t } from '../../theme/tokens'
import { InfoTip } from '../ui'
import { RefreshButton } from './RefreshButton'
import { ErrorState, LoadingState } from './ScreenState'

export type ScreenStatus = 'ready' | 'loading' | 'error'

export interface PageTemplateProps {
  title: string
  /** Contexto curto acima do título (ex.: operadora · mês). */
  eyebrow?: ReactNode
  subtitle?: ReactNode
  info?: ReactNode
  actions?: ReactNode
  onRefresh?: () => unknown | Promise<unknown>
  updatedAt?: Date | null
  status?: ScreenStatus
  error?: ReactNode
  /** Estado vazio: substitui o conteúdo quando presente. */
  empty?: ReactNode
  children?: ReactNode
}

const Root = styled.div`
  display: flex;
  flex-direction: column;
  gap: 28px;
  ${MOBILE} { gap: 20px; }
`
const Header = styled.header`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px 28px;
  flex-wrap: wrap;
  .eyebrow { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; font-size: 13px; font-weight: 500; color: ${t.c.muted}; }
  .eyebrow i { width: 6px; height: 6px; border-radius: 50%; background: ${t.c.accent}; }
  h1 {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: clamp(34px, 4.2vw, 58px);
    font-weight: 500;
    line-height: 1;
    letter-spacing: -0.055em;
    color: ${t.c.text};
  }
  /* A máscara precisa de folga para acentos (Ã, Â) e descendentes (ç, g, p), senão eles são cortados na entrada. */
  h1 .split-line { overflow: clip; padding: 0.14em 0 0.26em; margin: -0.14em 0 -0.26em; }
  .subtitle { margin-top: 14px; max-width: 70ch; font-size: 15px; color: ${t.c.muted}; }
  .tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  ${MOBILE} { .tools { width: 100%; } h1 { font-size: 34px; } }
`
const Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
`
const time = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

/**
 * Esqueleto de todas as telas: título grande com contexto, ações em pill à direita e o grid bento.
 * Entrada: o título sobe por linha (máscara) e os cards aparecem em sequência curta.
 */
export function PageTemplate({ title, eyebrow, subtitle, info, actions, onRefresh, updatedAt, status = 'ready', error, empty, children }: PageTemplateProps) {
  const head = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      if (prefersReducedMotion() || !head.current) return
      const h1 = head.current.querySelector('h1 .t')
      const split = h1 ? SplitText.create(h1, { type: 'lines,words', linesClass: 'split-line' }) : null
      const tl = gsap.timeline({ defaults: { ease: MOTION.ease } })
      if (split) tl.from(split.words, { yPercent: 140, duration: 0.8, stagger: 0.05 }, 0)
      tl.fromTo(head.current.querySelectorAll('.eyebrow, .subtitle, .tools > *'), { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.04, clearProps: 'transform,opacity,visibility' }, 0.15)
      return () => split?.revert()
    },
    { scope: head, dependencies: [title] },
  )

  useGSAP(
    () => {
      if (prefersReducedMotion() || !body.current) return
      const items = gsap.utils.selector(body)('[data-reveal]').filter((el) => !el.parentElement?.closest('[data-reveal]'))
      if (!items.length) return
      gsap.fromTo(items, { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: MOTION.ease, stagger: 0.07, delay: 0.1, overwrite: true, clearProps: 'transform,visibility,opacity' })
    },
    { scope: body, dependencies: [status, !!empty] },
  )

  let content: ReactNode = children
  if (status === 'loading') content = <LoadingState />
  else if (status === 'error') content = <ErrorState description={error} actions={onRefresh && <RefreshButton onRefresh={onRefresh} label="Tentar de novo" />} />
  else if (empty) content = empty

  return (
    <Root>
      <Header ref={head}>
        <div style={{ minWidth: 0 }}>
          {eyebrow && <div className="eyebrow"><i aria-hidden />{eyebrow}</div>}
          <h1><span className="t">{title}</span>{info && <InfoTip label={`Sobre: ${title}`}>{info}</InfoTip>}</h1>
          {subtitle && <p className="subtitle">{subtitle}</p>}
        </div>
        {(actions || onRefresh) && (
          <div className="tools">
            {actions}
            {onRefresh && <RefreshButton onRefresh={onRefresh} label={updatedAt ? `Atualizar (última vez às ${time(updatedAt)})` : 'Atualizar'} />}
          </div>
        )}
      </Header>
      <Body ref={body} aria-busy={status === 'loading'}>{content}</Body>
    </Root>
  )
}
