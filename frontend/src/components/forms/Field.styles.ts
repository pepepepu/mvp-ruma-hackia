import styled, { css } from 'styled-components'
import { theme as t } from '../../theme/tokens'

export const FieldRoot = styled.label`
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
  .label { font-size: 13px; font-weight: 600; color: ${t.color.textStrong}; }
  .hint { font-size: 12px; color: ${t.color.muted}; }
  .error { font-size: 12px; color: ${t.color.danger}; }
`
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
    color: ${t.color.subtle};
    pointer-events: none;
    transition: color 0.2s ease;
  }
  > .lead { left: 14px; }
  > .trail { right: 14px; }
  input, select, .control {
    width: 100%;
    height: ${t.control.height};
    padding: 0 ${(p) => (p.$trailing ? '40px' : '14px')} 0 ${(p) => (p.$icon ? '42px' : '14px')};
    border-radius: ${t.radius.sm};
    border: 1px solid ${(p) => (p.$invalid ? t.color.danger : t.color.border)};
    /* Fundo tingido: o campo se destaca do card branco. */
    background: ${t.color.tint};
    color: ${t.color.text};
    font: 14px ${t.font};
    appearance: none;
    transition: border-color 0.2s ease, box-shadow 0.2s ease;
    &::placeholder { color: ${t.color.subtle}; }
    &:hover { border-color: ${t.color.primaryBorder}; }
    &:focus, &[aria-expanded='true'] { outline: none; background: ${t.color.surface}; border-color: ${t.color.primary}; box-shadow: 0 0 0 4px color-mix(in srgb, ${t.color.primary} 16%, transparent); }
    ${(p) => p.$invalid && css`&:focus { box-shadow: 0 0 0 4px color-mix(in srgb, ${t.color.danger} 16%, transparent); }`}
  }
  &:focus-within > .lead { color: ${t.color.primary}; }
  input[type='month']::-webkit-calendar-picker-indicator { opacity: 0.6; cursor: pointer; }
`
