import { cssVar as v } from './themes'

export const theme = {
  font: '"Segoe UI", Arial, sans-serif',
  color: {
    bg: v('bg'),
    surface: v('surface'),
    surfaceAlt: v('surface2'),
    tint: v('tint'),
    text: v('text'),
    textStrong: v('textStrong'),
    muted: v('muted'),
    subtle: v('subtle'),
    border: v('border'),
    borderSoft: v('borderSoft'),
    borderStrong: v('border'),
    primary: v('primary'),
    primaryHover: v('primaryHover'),
    primaryBorder: v('primaryBorder'),
    primarySoft: v('primarySoft'),
    primaryText: v('primaryText'),
    focus: v('focus'),
    hero: v('hero'),
    heroText: v('heroText'),
    heroEyebrow: v('heroEyebrow'),
    amber: v('amber'),
    amberSoft: v('amberSoft'),
    danger: v('danger'),
    dangerSoft: v('dangerSoft'),
  },
  radius: { sm: '10px', md: '14px', lg: '16px', pill: '999px' },
  control: { height: '42px', padX: '18px' },
  shadow: { card: '0 1px 2px rgba(25, 40, 40, 0.04)', raised: '0 8px 24px rgba(25, 40, 40, 0.08)' },
} as const

export const MOBILE = '@media (max-width: 720px)'
