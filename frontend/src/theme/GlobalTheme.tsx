import { createGlobalStyle } from 'styled-components'
import { ACCENTS, paletteCSS } from './palette'
import { t } from './tokens'

export const GlobalTheme = createGlobalStyle`
  :root {
    ${paletteCSS('light')}
    --accent: ${ACCENTS[0].value};
    --accent-soft: color-mix(in srgb, var(--accent) 11%, var(--surface));
    --accent-line: color-mix(in srgb, var(--accent) 34%, transparent);
    --accent-text: color-mix(in srgb, var(--accent) 86%, var(--text));
    --focus: color-mix(in srgb, var(--accent) 55%, transparent);
    color-scheme: light;
  }
  :root[data-theme='dark'] { ${paletteCSS('dark')} color-scheme: dark; }

  *, *::before, *::after { box-sizing: border-box; }
  html { -webkit-text-size-adjust: 100%; }
  body {
    margin: 0;
    min-height: 100dvh;
    background: ${t.c.canvas};
    color: ${t.c.text};
    font: 14.5px/1.5 ${t.font};
    letter-spacing: -0.005em;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    text-rendering: optimizeLegibility;
  }
  h1, h2, h3, h4, p, dl, dd, figure { margin: 0; }
  button, input, select, textarea { font: inherit; color: inherit; letter-spacing: inherit; }
  button { background: none; border: 0; padding: 0; cursor: pointer; }
  button:disabled { cursor: default; }
  a { color: inherit; }
  :focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
  ::selection { background: var(--accent-soft); color: ${t.c.text}; }
  * { scrollbar-width: thin; scrollbar-color: ${t.c.sunkenStrong} transparent; }

  /* Troca de tema: o novo tema cresce num círculo a partir do botão. */
  ::view-transition-old(root), ::view-transition-new(root) { animation: none; mix-blend-mode: normal; }
  ::view-transition-new(root) {
    animation: vt-hold var(--vt-d, 0.8s) linear both;
    clip-path: circle(var(--vt-r, 0px) at var(--vt-x, 50%) var(--vt-y, 50%));
  }
  @keyframes vt-hold { from { opacity: 1; } to { opacity: 1; } }

  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { transition-duration: 0.01ms !important; }
  }

  /* Impressão: sempre em papel claro, e só o modal aberto. */
  @media print {
    :root[data-theme='dark'] { ${paletteCSS('light')} color-scheme: light; }
    .no-print, #screen { display: none !important; }
    dialog button, [role='dialog'] button { display: none !important; }
    body { background: #fff; }
  }
`
