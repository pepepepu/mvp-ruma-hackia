/**
 * Tokens de design. Cores são sempre variáveis CSS (definidas em GlobalTheme), então
 * modo noite e troca de acento acontecem sem re-renderizar nada.
 */
export const t = {
  font: '"Plus Jakarta Sans Variable", "Inter", system-ui, sans-serif',
  c: {
    canvas: 'var(--canvas)',
    surface: 'var(--surface)',
    sunken: 'var(--sunken)',
    sunkenStrong: 'var(--sunken-strong)',
    line: 'var(--line)',
    lineSoft: 'var(--line-soft)',
    ink: 'var(--ink)',
    onInk: 'var(--on-ink)',
    inkSoft: 'var(--ink-soft)',
    text: 'var(--text)',
    text2: 'var(--text2)',
    muted: 'var(--muted)',
    subtle: 'var(--subtle)',
    danger: 'var(--danger)',
    scrim: 'var(--scrim)',
    accent: 'var(--accent)',
    accentSoft: 'var(--accent-soft)',
    accentLine: 'var(--accent-line)',
    accentText: 'var(--accent-text)',
    onAccent: '#FFFFFF',
  },
  radius: { card: '22px', inner: '16px', sm: '12px', xs: '8px', pill: '9999px' },
  shadow: {
    card: '0 1px 2px rgba(var(--shadow-rgb), 0.03), 0 10px 30px -18px rgba(var(--shadow-rgb), 0.10)',
    raised: '0 2px 6px rgba(var(--shadow-rgb), 0.05), 0 24px 56px -20px rgba(var(--shadow-rgb), 0.28)',
    float: '0 12px 32px -10px rgba(var(--shadow-rgb), 0.35)',
  },
  control: { sm: '34px', md: '42px', lg: '50px' },
  ease: { out: 'power3.out', inOut: 'power2.inOut', back: 'back.out(1.6)' },
} as const

export const MOBILE = '@media (max-width: 720px)'
export const TABLET = '@media (max-width: 1080px)'
export const WIDE = '@media (min-width: 1500px)'

/** Números de KPI: geométricos, tracking negativo, sempre tabulares. */
export const numeric = `
  font-variant-numeric: tabular-nums;
  font-feature-settings: "tnum" 1, "lnum" 1;
`
