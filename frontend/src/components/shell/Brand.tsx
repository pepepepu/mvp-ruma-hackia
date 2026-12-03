import styled from 'styled-components'
import { t } from '../../theme/tokens'

const Root = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: ${t.c.text};
  text-decoration: none;
  .word { font-size: 21px; font-weight: 700; letter-spacing: -0.06em; line-height: 1; }
  .word i { color: ${t.c.accent}; font-style: normal; }
`

/**
 * Marca da Ruma: três hastes de alturas diferentes (uma "ruma" de poços) num círculo grafite;
 * a mais alta leva o acento, como o poço que vai para o topo da fila.
 */
export function RumaMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden>
      <circle cx="18" cy="18" r="18" style={{ fill: 'var(--ink)' }} />
      <g strokeWidth="1.6" strokeLinecap="round" style={{ stroke: 'var(--on-ink)' }} opacity="0.55">
        <path d="M11 26V18" />
        <path d="M25 26V15.5" />
      </g>
      <path d="M18 26V11" strokeWidth="1.6" strokeLinecap="round" style={{ stroke: 'var(--on-ink)' }} />
      <circle cx="11" cy="17" r="2.4" style={{ fill: 'var(--on-ink)' }} />
      <circle cx="25" cy="14.5" r="2.4" style={{ fill: 'var(--on-ink)' }} />
      <circle cx="18" cy="10" r="3" style={{ fill: 'var(--accent)' }} />
    </svg>
  )
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Root>
      <RumaMark />
      {!compact && <span className="word">ruma<i>.</i></span>}
    </Root>
  )
}
