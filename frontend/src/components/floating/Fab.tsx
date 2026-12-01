import type { ButtonHTMLAttributes } from 'react'
import styled, { css } from 'styled-components'
import { theme as t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'

export interface FabProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: IconName
  label: string
  active?: boolean
  tone?: 'primary' | 'surface'
  hideTip?: boolean
}

const Button = styled.button<{ $tone: 'primary' | 'surface'; $active: boolean }>`
  position: relative;
  display: grid;
  place-items: center;
  width: 54px;
  height: 54px;
  padding: 0;
  border-radius: 50%;
  pointer-events: auto;
  transition: transform 0.25s ease, box-shadow 0.25s ease, background 0.2s ease, border-color 0.2s ease;
  ${(p) =>
    p.$tone === 'primary'
      ? css`
          background: ${t.color.primary};
          border: 1px solid ${t.color.primary};
          color: #fff;
          box-shadow: 0 10px 26px color-mix(in srgb, ${t.color.primary} 38%, transparent);
          &:hover { background: ${t.color.primaryHover}; border-color: ${t.color.primaryHover}; }
        `
      : css`
          background: ${t.color.surface};
          border: 1px solid ${p.$active ? t.color.primary : t.color.border};
          color: ${t.color.primaryText};
          box-shadow: 0 10px 26px rgba(16, 40, 38, 0.14);
          &:hover { border-color: ${t.color.primaryBorder}; }
        `}
  &:hover { transform: translateY(-2px); }
  &:active { transform: translateY(0) scale(0.97); }
  &:focus-visible { outline: 3px solid ${t.color.focus}; outline-offset: 3px; }

  .ico { grid-area: 1 / 1; display: grid; transition: opacity 0.25s ease, transform 0.3s ease; }
  .ico.close { opacity: ${(p) => (p.$active ? 1 : 0)}; transform: scale(${(p) => (p.$active ? 1 : 0.6)}); }
  .ico.main { opacity: ${(p) => (p.$active ? 0 : 1)}; transform: scale(${(p) => (p.$active ? 0.6 : 1)}); }

  .tip {
    position: absolute;
    right: 0;
    bottom: calc(100% + 10px);
    padding: 7px 11px;
    border-radius: 8px;
    background: #172322;
    color: #fff;
    font: 600 12.5px/1.2 ${t.font};
    white-space: nowrap;
    opacity: 0;
    transform: translateY(4px);
    pointer-events: none;
    transition: opacity 0.18s ease, transform 0.18s ease;
  }
  &:hover .tip, &:focus-visible .tip { opacity: 1; transform: none; }
  &[data-hide-tip='true'] .tip { display: none; }
  @media (hover: none) { .tip { display: none; } }
`
export function Fab({ icon, label, active = false, tone = 'surface', hideTip, ...rest }: FabProps) {
  return (
    <Button type="button" aria-label={label} aria-expanded={active} $tone={tone} $active={active} data-hide-tip={hideTip} {...rest}>
      <span className="ico main"><Icon name={icon} size={24} weight="duotone" className="" /></span>
      <span className="ico close"><Icon name="close" size={22} weight="bold" className="" /></span>
      <span className="tip" aria-hidden>{label}</span>
    </Button>
  )
}
