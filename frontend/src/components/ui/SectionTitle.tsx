import type { ReactNode } from 'react'
import styled from 'styled-components'
import { t } from '../../theme/tokens'
import { InfoTip } from './InfoTip'

const Root = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 6px;
  h2 { display: flex; align-items: center; gap: 4px; font-size: clamp(21px, 1.8vw, 26px); font-weight: 500; letter-spacing: -0.04em; color: ${t.c.text}; }
  .sub { margin-top: 4px; font-size: 13px; color: ${t.c.muted}; }
`
/** Link textual sublinhado ("Ver todos"), como na referência. */
export const TextLink = styled.button`
  flex: none;
  padding-bottom: 3px;
  border-bottom: 1px solid ${t.c.subtle};
  font-size: 13.5px;
  font-weight: 500;
  color: ${t.c.text2};
  transition: color 0.2s ease, border-color 0.2s ease;
  &:hover { color: ${t.c.text}; border-color: ${t.c.text}; }
`

/** Título de seção fora de card (sobre o canvas), com ação opcional à direita. */
export function SectionTitle({ title, subtitle, info, action }: { title: ReactNode; subtitle?: ReactNode; info?: ReactNode; action?: ReactNode }) {
  return (
    <Root>
      <div>
        <h2>{title}{info && <InfoTip>{info}</InfoTip>}</h2>
        {subtitle && <p className="sub">{subtitle}</p>}
      </div>
      {action}
    </Root>
  )
}
