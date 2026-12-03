/**
 * Paleta do Ruma. Mais de 90% da tela é neutra: canvas cinza claro, cards brancos e tinta grafite
 * para o estado ativo. Uma única cor de acento (trocável) marca o que pede atenção.
 */
export const palettes = {
  light: {
    canvas: '#F4F5F7',
    surface: '#FFFFFF',
    sunken: '#EDEFF2',
    sunkenStrong: '#E3E6EA',
    line: '#E4E7EB',
    lineSoft: '#EEF0F3',
    ink: '#14161A',
    onInk: '#FFFFFF',
    inkSoft: '#2A2D33',
    text: '#14161A',
    text2: '#3E434B',
    muted: '#6C727C',
    subtle: '#9EA4AD',
    danger: '#C23B22',
    scrim: 'rgba(20, 22, 26, 0.38)',
    shadowRgb: '20, 22, 26',
  },
  dark: {
    canvas: '#0E0F11',
    surface: '#17191C',
    sunken: '#202328',
    sunkenStrong: '#2A2E34',
    line: '#272A30',
    lineSoft: '#1F2226',
    ink: '#F1F2F4',
    onInk: '#121316',
    inkSoft: '#D4D7DC',
    text: '#F1F2F4',
    text2: '#C8CCD2',
    muted: '#8D939C',
    subtle: '#5D636C',
    danger: '#F0765C',
    scrim: 'rgba(0, 0, 0, 0.55)',
    shadowRgb: '0, 0, 0',
  },
} as const

export type ThemeName = keyof typeof palettes
export type ColorToken = keyof typeof palettes.light

/** Acentos disponíveis. O primeiro é o padrão do site (Petróleo); a troca é só a variável --accent. */
export const ACCENTS = [
  { id: 'petroleo', label: 'Petróleo', value: '#0E8A7D' },
  { id: 'cobalto', label: 'Cobalto', value: '#3159E6' },
  { id: 'brasa', label: 'Brasa', value: '#E4572E' },
  { id: 'ambar', label: 'Âmbar', value: '#D48A0A' },
] as const

export type AccentId = (typeof ACCENTS)[number]['id']

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())
export const varName = (k: ColorToken) => `--${kebab(k)}`

export function paletteCSS(theme: ThemeName) {
  return Object.entries(palettes[theme])
    .map(([k, v]) => `${varName(k as ColorToken)}:${v};`)
    .join('')
}
