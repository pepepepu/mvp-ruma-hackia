import type { ReactNode } from 'react'
import styled from 'styled-components'
import { MOBILE, theme as t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'
import { InfoTip } from '../InfoTip'

/** Cada KPI tem a sua cor: o olho acha o número certo sem ler o rótulo. */
export type KpiTone = 'danger' | 'amber' | 'primary' | 'blue' | 'violet'

const TONES: Record<KpiTone, { fg: string; bg: string }> = {
  danger: { fg: t.color.danger, bg: t.color.dangerSoft },
  amber: { fg: t.color.amber, bg: t.color.amberSoft },
  primary: { fg: t.color.primaryText, bg: t.color.primarySoft },
  blue: { fg: t.color.blue, bg: t.color.blueSoft },
  violet: { fg: t.color.violet, bg: t.color.violetSoft },
}

/**
 * KPI: fundo tingido com a cor do indicador, ícone sólido na mesma cor, número grande e rótulo curto.
 * Sem borda: não se confunde com os cards de conteúdo.
 */
const Item = styled.article<{ $fg: string; $bg: string }>`
  min-width: 0;
  padding: 18px 20px;
  border-radius: ${t.radius.lg};
  background: ${(p) => p.$bg};
  .label { display: flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 500; color: ${t.color.muted}; }
  .row { display: flex; align-items: center; gap: 10px; margin-top: 10px; }
  .chip { flex: none; display: grid; place-items: center; width: 28px; height: 28px; border-radius: 8px; background: ${(p) => p.$fg}; color: ${t.color.surface}; }
  .value {
    display: flex;
    align-items: baseline;
    gap: 6px;
    font-size: clamp(26px, 2.2vw, 32px);
    font-weight: 700;
    line-height: 1.05;
    letter-spacing: -0.03em;
    font-variant-numeric: tabular-nums;
    color: ${t.color.text};
    white-space: nowrap;
  }
  .unit { font-size: 13px; font-weight: 600; letter-spacing: 0; color: ${t.color.muted}; }
  .hint { margin-top: 10px; font-size: 12.5px; font-weight: 500; color: ${(p) => p.$fg}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  ${MOBILE} { padding: 14px 16px; }
`

export interface KpiProps {
  label: string
  value: ReactNode
  unit?: string
  /** Uma informação de contexto, curta. */
  hint?: ReactNode
  /** Explicação longa: vai para o tooltip do rótulo. */
  info?: ReactNode
  icon?: IconName
  tone?: KpiTone
}

export function Kpi({ label, value, unit, hint, info, icon, tone = 'primary' }: KpiProps) {
  const c = TONES[tone]
  return (
    <Item $fg={c.fg} $bg={c.bg} data-reveal>
      <div className="label">{label}{info && <InfoTip label={label}>{info}</InfoTip>}</div>
      <div className="row">
        {icon && <span className="chip"><Icon name={icon} size={16} weight="bold" className="" /></span>}
        <div className="value">{value}{unit && <span className="unit">{unit}</span>}</div>
      </div>
      {hint && <div className="hint">{hint}</div>}
    </Item>
  )
}

export const KpiStrip = styled.div`
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 12px;
  @media (max-width: 960px) {
    grid-auto-flow: row;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
`
