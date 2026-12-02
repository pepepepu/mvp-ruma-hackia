import type { ReactNode } from 'react'
import styled from 'styled-components'
import { theme as t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'

const Root = styled.div`
  min-width: 0;
  padding: 12px 13px;
  border-radius: 12px;
  background: ${t.color.surfaceAlt};
  border: 1px solid ${t.color.borderSoft};
  .top { display: flex; align-items: center; gap: 7px; font-size: 12px; color: ${t.color.muted}; }
  .top svg { color: ${t.color.primaryText}; }
  strong { display: block; margin-top: 6px; font-size: 20px; font-variant-numeric: tabular-nums; line-height: 1.15; letter-spacing: -0.03em; color: ${t.color.text}; }
  strong small { font-size: 11.5px; font-weight: 600; color: ${t.color.subtle}; letter-spacing: 0; margin-left: 3px; }
  .hint { margin-top: 3px; font-size: 11.5px; color: ${t.color.muted}; }
  .hint.down { color: ${t.color.amber}; }
  .hint.up { color: ${t.color.primaryText}; }
`
export function MetricTile({ icon, label, value, unit, hint, trend }: { icon?: IconName; label: string; value: ReactNode; unit?: string; hint?: ReactNode; trend?: 'up' | 'down' }) {
  return (
    <Root>
      <div className="top">{icon && <Icon name={icon} size={15} className="" />}{label}</div>
      <strong>{value}{unit && <small>{unit}</small>}</strong>
      {hint && <div className={'hint ' + (trend ?? '')}>{hint}</div>}
    </Root>
  )
}

export const MetricGrid = styled.div<{ $cols?: number }>`
  display: grid;
  grid-template-columns: repeat(${(p) => p.$cols ?? 2}, minmax(0, 1fr));
  gap: 8px;
`
