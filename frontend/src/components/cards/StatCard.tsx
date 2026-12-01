import type { ReactNode } from 'react'
import styled from 'styled-components'
import { theme as t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'

type Tone = 'primary' | 'amber'

const Root = styled.article`
  min-width: 0;
  padding: 18px 18px 16px;
  background: ${t.color.surface};
  border: 1px solid ${t.color.border};
  border-radius: ${t.radius.md};
  box-shadow: ${t.shadow.card};
  .top { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: ${t.color.muted}; font-size: 13px; font-weight: 600; }
  strong { display: block; margin: 10px 0 4px; font-size: clamp(25px, 2vw, 34px); line-height: 1.2; letter-spacing: -0.045em; color: ${t.color.text}; }
  small { display: block; font-size: 12.5px; color: ${t.color.muted}; }
`
const Chip = styled.span<{ $tone: Tone }>`
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: ${(p) => (p.$tone === 'amber' ? t.color.amberSoft : t.color.primarySoft)};
  color: ${(p) => (p.$tone === 'amber' ? t.color.amber : t.color.primaryText)};
`
export function StatCard({ label, value, hint, icon, tone = 'primary' }: { label: string; value: ReactNode; hint?: ReactNode; icon: IconName; tone?: Tone }) {
  return (
    <Root>
      <div className="top">
        {label}
        <Chip $tone={tone}><Icon name={icon} size={18} weight="duotone" className="" /></Chip>
      </div>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </Root>
  )
}

export const StatGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  @media (max-width: 960px) { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
`
