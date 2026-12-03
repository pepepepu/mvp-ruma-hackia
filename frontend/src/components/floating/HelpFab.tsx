import styled from 'styled-components'
import { MOBILE, t } from '../../theme/tokens'
import { Icon } from '../Icon'

const Fab = styled.button<{ $open: boolean }>`
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 46;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  height: 52px;
  padding: 0 22px 0 18px;
  border-radius: ${t.radius.pill};
  background: ${(p) => (p.$open ? t.c.ink : t.c.accent)};
  color: ${(p) => (p.$open ? t.c.onInk : t.c.onAccent)};
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  box-shadow: ${t.shadow.float};
  transition: background 0.2s ease, transform 0.15s ease;
  &:hover { background: ${(p) => (p.$open ? t.c.inkSoft : `color-mix(in srgb, ${t.c.accent} 88%, #000)`)}; }
  &:active { transform: scale(0.97); }
  ${MOBILE} {
    /* No celular a ajuda abre como folha de baixo, que cobre o botão. */
    z-index: 44;
    right: 16px;
    bottom: calc(16px + env(safe-area-inset-bottom));
    width: 52px;
    padding: 0;
    justify-content: center;
    .label { display: none; }
  }
`

/** Botão flutuante no canto inferior direito que abre e fecha o chat de ajuda. */
export function HelpFab({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <Fab
      type="button"
      className="no-print"
      data-dock-toggle
      $open={open}
      aria-expanded={open}
      aria-label={open ? 'Fechar ajuda' : 'Pergunte à Ruma: tire dúvidas sobre a aplicação'}
      aria-keyshortcuts="Shift+?"
      title="Pergunte à Ruma (atalho: ?)"
      onClick={onToggle}
    >
      <Icon name={open ? 'close' : 'chat'} size={20} weight="bold" />
      <span className="label">{open ? 'Fechar' : 'Pergunte à Ruma'}</span>
    </Fab>
  )
}
