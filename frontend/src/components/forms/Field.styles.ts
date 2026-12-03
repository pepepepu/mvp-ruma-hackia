import styled, { css } from 'styled-components'
import { t } from '../../theme/tokens'

export const FieldRoot = styled.label`
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  .label { font-size: 13px; font-weight: 600; color: ${t.c.text}; }
  .hint { font-size: 12px; color: ${t.c.muted}; }
  .error { font-size: 12px; font-weight: 600; color: ${t.c.danger}; }
`
/** Campo em pill: fundo afundado, sem borda; no foco ganha o branco do card e um anel discreto. */
export const ControlWrap = styled.span<{ $icon: boolean; $invalid: boolean; $trailing?: boolean }>`
  position: relative;
  display: flex;
  align-items: center;
  > .lead, > .trail {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    display: grid;
    place-items: center;
    color: ${t.c.muted};
    pointer-events: none;
    transition: color 0.2s ease;
  }
  > .lead { left: 16px; }
  > .trail { right: 16px; }
  input, select, .control {
    width: 100%;
    height: ${t.control.md};
    padding: 0 ${(p) => (p.$trailing ? '42px' : '18px')} 0 ${(p) => (p.$icon ? '44px' : '18px')};
    border: 0;
    border-radius: ${t.radius.pill};
    background: ${t.c.sunken};
    color: ${t.c.text};
    font-size: 13.5px;
    font-weight: 500;
    appearance: none;
    box-shadow: inset 0 0 0 1px ${(p) => (p.$invalid ? t.c.danger : 'transparent')};
    transition: background 0.2s ease, box-shadow 0.2s ease;
    &::placeholder { color: ${t.c.muted}; font-weight: 400; }
    &::-webkit-search-cancel-button { display: none; }
    &:hover { background: ${t.c.sunkenStrong}; }
    &:focus, &[aria-expanded='true'] {
      outline: none;
      background: ${t.c.surface};
      box-shadow: inset 0 0 0 1px ${(p) => (p.$invalid ? t.c.danger : t.c.line)}, 0 0 0 4px ${t.c.sunken};
    }
    ${(p) => p.$invalid && css`&:focus { box-shadow: inset 0 0 0 1px ${t.c.danger}, 0 0 0 4px color-mix(in srgb, ${t.c.danger} 14%, transparent); }`}
  }
  &:focus-within > .lead { color: ${t.c.text}; }
`
