import styled, { css } from 'styled-components'
import { t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'

export type IconTileTone = 'soft' | 'ink' | 'accent' | 'outline'

const TONES: Record<IconTileTone, ReturnType<typeof css>> = {
  soft: css`background: ${t.c.sunken}; color: ${t.c.text};`,
  ink: css`background: ${t.c.ink}; color: ${t.c.onInk};`,
  accent: css`background: ${t.c.accent}; color: ${t.c.onAccent};`,
  outline: css`background: ${t.c.surface}; color: ${t.c.text}; box-shadow: inset 0 0 0 1px ${t.c.line};`,
}

const Root = styled.span<{ $size: number; $tone: IconTileTone; $round: boolean }>`
  display: grid;
  place-items: center;
  flex: none;
  width: ${(p) => p.$size}px;
  height: ${(p) => p.$size}px;
  border-radius: ${(p) => (p.$round ? t.radius.pill : `${Math.round(p.$size * 0.3)}px`)};
  ${(p) => TONES[p.$tone]}
`

/** Ícone em quadrado arredondado (ou círculo): identifica cards e itens de lista. */
export function IconTile({ icon, size = 40, tone = 'soft', round = false, label }: { icon: IconName; size?: number; tone?: IconTileTone; round?: boolean; label?: string }) {
  return (
    <Root $size={size} $tone={tone} $round={round} aria-label={label} aria-hidden={label ? undefined : true}>
      <Icon name={icon} size={Math.round(size * 0.45)} weight={tone === 'soft' || tone === 'outline' ? 'regular' : 'bold'} />
    </Root>
  )
}
