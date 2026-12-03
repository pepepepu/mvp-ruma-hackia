import { createGlobalStyle } from 'styled-components'
import { paletteCSS } from './themes'

export const GlobalTheme = createGlobalStyle`
  :root { ${paletteCSS('light')} color-scheme: light; }
  :root[data-theme='dark'] { ${paletteCSS('dark')} color-scheme: dark; }

  /* Impressão: sempre em papel claro, e só o modal aberto (ele fica direto no <body>). */
  @media print {
    :root[data-theme='dark'] { ${paletteCSS('light')} color-scheme: light; }
    body:has(> dialog[open]) > :not(dialog[open]) { display: none !important; }
  }

  ::view-transition-old(root),
  ::view-transition-new(root) { animation: none; mix-blend-mode: normal; }
  ::view-transition-new(root) {
    animation: vt-hold var(--vt-d, 0.8s) linear both;
    clip-path: circle(var(--vt-r, 0px) at var(--vt-x, 50%) var(--vt-y, 50%));
  }
  @keyframes vt-hold { from { opacity: 1; } to { opacity: 1; } }
`
