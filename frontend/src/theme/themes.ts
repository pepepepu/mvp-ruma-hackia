export const palettes = {
  light: {
    bg: '#f6f6f2',
    surface: '#ffffff',
    surface2: '#f6f8f5',
    tint: '#f1f6f2',
    rowHover: '#f2f7f3',
    rowSelected: '#edf6f2',
    border: '#dbe1da',
    borderSoft: '#e7ebe6',
    text: '#192828',
    textStrong: '#30423d',
    muted: '#5b6d64',
    subtle: '#788a80',
    primary: '#176b68',
    primaryHover: '#13595a',
    primaryBorder: '#39847c',
    primaryText: '#1f5f57',
    primarySoft: '#e4f1ec',
    focus: '#51a99a',
    amber: '#985b0f',
    amberSoft: '#fdf0dc',
    amberFill: '#f6dab2',
    neutralPill: '#edf0ed',
    hero: '#133f40',
    heroText: '#d4e6e1',
    heroEyebrow: '#a6d8cb',
    danger: '#9c3f20',
    dangerSoft: '#fbebe4',
    toast: '#193e37',
    chartGrid: '#e2e9e3',
    chartText: '#62746a',
    chartReal: '#16796f',
    chartShadow: '#6a7a72',
    chartLoss: '#f9e2bc',
  },
  dark: {
    bg: '#0e1415',
    surface: '#161f21',
    surface2: '#1b2628',
    tint: '#1a2a29',
    rowHover: '#1b2a2a',
    rowSelected: '#1d3432',
    border: '#2a383a',
    borderSoft: '#222e30',
    text: '#e3ebe9',
    textStrong: '#d2dedb',
    muted: '#9db0aa',
    subtle: '#73877f',
    primary: '#2f9488',
    primaryHover: '#38a598',
    primaryBorder: '#4fb3a5',
    primaryText: '#8fd6ca',
    primarySoft: '#173532',
    focus: '#5cc0b0',
    amber: '#f0b45a',
    amberSoft: '#3a2c16',
    amberFill: '#5c4420',
    neutralPill: '#263234',
    hero: '#133f40',
    heroText: '#c9e0da',
    heroEyebrow: '#8fd0c8',
    danger: '#f08a6a',
    dangerSoft: '#3a1f17',
    toast: '#1f4d46',
    chartGrid: '#26342f',
    chartText: '#8ea39b',
    chartReal: '#4fc1b1',
    chartShadow: '#8a9b94',
    chartLoss: '#5c4420',
  },
} as const

export type ColorName = keyof typeof palettes.light
export type ThemeName = keyof typeof palettes

const kebab = (s: string) => s.replace(/[A-Z0-9]+/g, (m) => '-' + m.toLowerCase())
export const cssVar = (name: ColorName) => `var(--c${kebab(name).replace(/^/, '-')})`
export const varName = (name: ColorName) => `--c-${kebab(name).replace(/^-/, '')}`
export function paletteCSS(theme: ThemeName) {
  return Object.entries(palettes[theme])
    .map(([k, v]) => `${varName(k as ColorName)}:${v};`)
    .join('')
}
