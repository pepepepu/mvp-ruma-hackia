import type { ReactNode } from 'react'
import styled, { css } from 'styled-components'
import { MOBILE, numeric, t } from '../../theme/tokens'
import { CountUp } from './CountUp'
import { InfoTip } from './InfoTip'

export type KpiSize = 'xl' | 'lg' | 'md' | 'sm'
const SIZE: Record<KpiSize, string> = { xl: 'clamp(44px, 5vw, 68px)', lg: 'clamp(32px, 3vw, 42px)', md: '28px', sm: '21px' }

const Root = styled.div<{ $size: KpiSize }>`
  min-width: 0;
  .label { display: flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 500; color: ${t.c.muted}; white-space: nowrap; }
  .value {
    display: flex;
    align-items: baseline;
    gap: 6px;
    margin-top: ${(p) => (p.$size === 'xl' ? '2px' : '6px')};
    font-size: ${(p) => SIZE[p.$size]};
    font-weight: ${(p) => (p.$size === 'xl' || p.$size === 'lg' ? 500 : 600)};
    line-height: 1;
    letter-spacing: ${(p) => (p.$size === 'sm' ? '-0.025em' : '-0.05em')};
    color: ${t.c.text};
    white-space: nowrap;
    ${numeric}
  }
  .unit { font-size: ${(p) => (p.$size === 'xl' ? '16px' : '13px')}; font-weight: 500; letter-spacing: -0.01em; color: ${t.c.muted}; }
  .hint { margin-top: ${(p) => (p.$size === 'xl' ? '12px' : '8px')}; max-width: 34ch; font-size: 13px; line-height: 1.4; color: ${t.c.muted}; }
  .hint b { color: ${t.c.text}; font-weight: 600; }
  .hint.accent { color: ${t.c.accentText}; font-weight: 600; }
`

export interface KpiProps {
  label?: ReactNode
  /** Número animado (com `format`) ou conteúdo pronto. */
  value: number | ReactNode
  format?: (n: number) => string
  unit?: ReactNode
  hint?: ReactNode
  hintTone?: 'muted' | 'accent'
  info?: ReactNode
  size?: KpiSize
  className?: string
}

/** Indicador: rótulo pequeno, número grande com tracking negativo e números tabulares. */
export function Kpi({ label, value, format, unit, hint, hintTone = 'muted', info, size = 'md', className }: KpiProps) {
  return (
    <Root $size={size} className={className}>
      {label && <div className="label">{label}{info && <InfoTip label={typeof label === 'string' ? label : undefined}>{info}</InfoTip>}</div>}
      <div className="value">
        {typeof value === 'number' && format ? <CountUp value={value} format={format} /> : value}
        {unit && <span className="unit">{unit}</span>}
      </div>
      {hint && <div className={'hint' + (hintTone === 'accent' ? ' accent' : '')}>{hint}</div>}
    </Root>
  )
}

/**
 * Colunas de indicadores lado a lado, cada uma com uma linha vertical à esquerda.
 * A linha ganha a cor do acento quando a coluna pede atenção.
 */
export const KpiColumns = styled.div<{ $cols?: number }>`
  display: grid;
  grid-template-columns: repeat(${(p) => p.$cols ?? 3}, minmax(0, 1fr));
  gap: 0;
  ${MOBILE} { grid-template-columns: repeat(2, minmax(0, 1fr)); row-gap: 22px; }
`
export const KpiColumn = styled.div<{ $tone?: 'accent' | 'ink' | 'muted' }>`
  position: relative;
  min-width: 0;
  padding: 2px 18px 0 20px;
  &::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 1.5px;
    border-radius: 2px;
    ${(p) =>
      p.$tone === 'accent'
        ? css`background: ${t.c.accent};`
        : p.$tone === 'ink'
          ? css`background: ${t.c.ink};`
          : css`background: ${t.c.line};`}
  }
`
