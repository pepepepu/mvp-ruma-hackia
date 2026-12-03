import type { ReactNode } from 'react'
import styled, { css } from 'styled-components'
import type { Status } from '../../domain/types'
import { t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'

export type TagTone = 'ink' | 'accent' | 'accentSoft' | 'soft' | 'outline' | 'dashed' | 'muted'

const TONES: Record<TagTone, ReturnType<typeof css>> = {
  ink: css`background: ${t.c.ink}; color: ${t.c.onInk};`,
  accent: css`background: ${t.c.accent}; color: ${t.c.onAccent};`,
  accentSoft: css`background: ${t.c.accentSoft}; color: ${t.c.accentText}; box-shadow: inset 0 0 0 1px ${t.c.accentLine};`,
  soft: css`background: ${t.c.sunken}; color: ${t.c.text2};`,
  outline: css`background: transparent; color: ${t.c.text2}; box-shadow: inset 0 0 0 1px ${t.c.line};`,
  dashed: css`background: transparent; color: ${t.c.muted}; outline: 1px dashed ${t.c.subtle}; outline-offset: -1px;`,
  muted: css`background: ${t.c.sunken}; color: ${t.c.subtle};`,
}

const Root = styled.span<{ $tone: TagTone; $size: 'sm' | 'md' }>`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: ${(p) => (p.$size === 'sm' ? '22px' : '26px')};
  padding: 0 ${(p) => (p.$size === 'sm' ? '9px' : '11px')};
  border-radius: ${t.radius.pill};
  font-size: ${(p) => (p.$size === 'sm' ? '11.5px' : '12.5px')};
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  ${(p) => TONES[p.$tone]}
`

export function Tag({ tone = 'soft', size = 'sm', icon, title, children }: { tone?: TagTone; size?: 'sm' | 'md'; icon?: IconName; title?: string; children: ReactNode }) {
  return (
    <Root $tone={tone} $size={size} title={title}>
      {icon && <Icon name={icon} size={size === 'sm' ? 12 : 14} weight="bold" />}
      {children}
    </Root>
  )
}

/**
 * Situação do poço. Só "Investigar" usa o acento cheio; decisões da equipe usam a tinta grafite;
 * o resto fica neutro. Assim a cor sempre significa "precisa de atenção".
 */
export const STATUS_TONE: Record<Status, TagTone> = {
  Investigar: 'accent',
  Observar: 'accentSoft',
  'Pode esperar': 'soft',
  'Sem referência': 'dashed',
  'Visita marcada': 'ink',
  Visitado: 'outline',
  Descartado: 'muted',
}

export function StatusTag({ status, size = 'sm' }: { status: Status; size?: 'sm' | 'md' }) {
  return <Tag tone={STATUS_TONE[status]} size={size}>{status}</Tag>
}
