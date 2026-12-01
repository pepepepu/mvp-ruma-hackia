import type { ButtonHTMLAttributes, ReactNode } from 'react'
import styled, { css } from 'styled-components'
import { theme as t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'

type Variant = 'primary' | 'secondary' | 'ghost'

const Button = styled.button<{ $variant: Variant; $iconOnly: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: ${t.control.height};
  padding: ${(p) => (p.$iconOnly ? '0' : `0 ${t.control.padX}`)};
  width: ${(p) => (p.$iconOnly ? t.control.height : 'auto')};
  border-radius: ${t.radius.sm};
  font: 600 13.5px/1 ${t.font};
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease, color 0.2s ease, box-shadow 0.2s ease;
  ${(p) =>
    p.$variant === 'primary'
      ? css`
          background: ${t.color.primary};
          border: 1px solid ${t.color.primary};
          color: #fff;
          &:hover:not(:disabled) { background: ${t.color.primaryHover}; border-color: ${t.color.primaryHover}; }
        `
      : p.$variant === 'secondary'
        ? css`
            background: ${t.color.surface};
            border: 1px solid ${t.color.border};
            color: ${t.color.text};
            &:hover:not(:disabled) { border-color: ${t.color.primaryBorder}; color: ${t.color.primaryText}; }
          `
        : css`
            background: transparent;
            border: 1px solid transparent;
            color: ${t.color.muted};
            &:hover:not(:disabled) { background: ${t.color.primarySoft}; color: ${t.color.primary}; }
          `}
  &:disabled { opacity: 0.45; cursor: default; }
  &:focus-visible { outline: 3px solid ${t.color.focus}; outline-offset: 2px; }
`
export interface ActionButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon?: IconName
  variant?: Variant
  children?: ReactNode
}

export function ActionButton({ icon, variant = 'secondary', children, type = 'button', ...rest }: ActionButtonProps) {
  return (
    <Button type={type} $variant={variant} $iconOnly={!children} {...rest}>
      {icon && <Icon name={icon} size={17} weight={variant === 'primary' ? 'bold' : 'regular'} className="" />}
      {children}
    </Button>
  )
}
