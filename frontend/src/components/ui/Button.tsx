import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import styled, { css } from 'styled-components'
import { t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'

export type ButtonVariant = 'solid' | 'outline' | 'soft' | 'ghost' | 'accent'
export type ButtonSize = 'sm' | 'md' | 'lg'

const HEIGHT: Record<ButtonSize, string> = { sm: t.control.sm, md: t.control.md, lg: t.control.lg }
const PAD: Record<ButtonSize, string> = { sm: '0 14px', md: '0 18px', lg: '0 22px' }
const FONT: Record<ButtonSize, string> = { sm: '12.5px', md: '13.5px', lg: '14.5px' }

const VARIANTS: Record<ButtonVariant, ReturnType<typeof css>> = {
  solid: css`
    background: ${t.c.ink};
    color: ${t.c.onInk};
    &:hover:not(:disabled) { background: ${t.c.inkSoft}; }
  `,
  outline: css`
    background: ${t.c.surface};
    color: ${t.c.text};
    box-shadow: inset 0 0 0 1px ${t.c.line};
    &:hover:not(:disabled) { box-shadow: inset 0 0 0 1px ${t.c.subtle}; }
  `,
  soft: css`
    background: ${t.c.sunken};
    color: ${t.c.text};
    &:hover:not(:disabled) { background: ${t.c.sunkenStrong}; }
  `,
  ghost: css`
    background: transparent;
    color: ${t.c.text2};
    &:hover:not(:disabled) { background: ${t.c.sunken}; color: ${t.c.text}; }
  `,
  accent: css`
    background: ${t.c.accent};
    color: ${t.c.onAccent};
    &:hover:not(:disabled) { background: color-mix(in srgb, ${t.c.accent} 88%, #000); }
  `,
}

const Root = styled.button<{ $variant: ButtonVariant; $size: ButtonSize; $iconOnly: boolean; $block: boolean }>`
  position: relative;
  display: ${(p) => (p.$block ? 'flex' : 'inline-flex')};
  width: ${(p) => (p.$block ? '100%' : p.$iconOnly ? HEIGHT[p.$size] : 'auto')};
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex: none;
  height: ${(p) => HEIGHT[p.$size]};
  padding: ${(p) => (p.$iconOnly ? '0' : PAD[p.$size])};
  border-radius: ${t.radius.pill};
  font-size: ${(p) => FONT[p.$size]};
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  transition: background 0.2s ease, color 0.2s ease, box-shadow 0.2s ease, transform 0.15s ease;
  ${(p) => VARIANTS[p.$variant]}
  &:active:not(:disabled) { transform: scale(0.97); }
  &:disabled { opacity: 0.42; }
  svg { flex: none; }
  .trail { margin-right: -4px; transition: transform 0.2s ease; }
  &:hover:not(:disabled) .trail { transform: translateX(2px); }
`

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: IconName
  /** Ícone depois do texto (ex.: seta de "ver mais"). */
  trailing?: IconName
  block?: boolean
  children?: ReactNode
}

/** Botão pill. Sem texto, vira um círculo só com o ícone (use aria-label). */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'outline', size = 'md', icon, trailing, block = false, type = 'button', children, ...rest },
  ref,
) {
  const iconSize = size === 'sm' ? 15 : size === 'lg' ? 19 : 17
  return (
    <Root ref={ref} type={type} $variant={variant} $size={size} $iconOnly={!children} $block={block} {...rest}>
      {icon && <Icon name={icon} size={iconSize} weight={variant === 'solid' || variant === 'accent' ? 'bold' : 'regular'} />}
      {children}
      {trailing && <Icon name={trailing} size={iconSize - 2} weight="bold" className="trail" />}
    </Root>
  )
})
