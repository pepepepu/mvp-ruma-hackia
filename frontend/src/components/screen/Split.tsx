import styled from 'styled-components'

/**
 * Duas colunas que ocupam o resto de uma tela limitada a 100dvh (`MainScreenTemplate fit`).
 * Cada coluna rola por dentro. Abaixo de 960px, vira uma coluna só e a página volta a rolar.
 */
export const Split = styled.div<{ $cols?: string }>`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: ${(p) => p.$cols ?? 'minmax(0, 1.4fr) minmax(360px, 1fr)'};
  gap: 16px;
  > * { min-height: 0; }
  @media (max-width: 960px) { grid-template-columns: 1fr; }
`

/** Coluna com rolagem própria; os filhos não encolhem. */
export const ScrollColumn = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  padding-right: 2px;
  scrollbar-width: thin;
  scrollbar-color: var(--c-border) transparent;
  > * { flex: none; }
  @media (max-width: 960px) { overflow: visible; padding-right: 0; }
`
