import styled from 'styled-components'
import { TABLET } from '../../theme/tokens'

/**
 * Grid bento: colunas assimétricas que viram uma coluna só em telas estreitas.
 * Ex.: <Bento $cols="minmax(0, 1.7fr) minmax(340px, 1fr)">.
 */
export const Bento = styled.div<{ $cols?: string; $gap?: number; $align?: 'start' | 'stretch' }>`
  display: grid;
  grid-template-columns: ${(p) => p.$cols ?? 'minmax(0, 1.6fr) minmax(340px, 1fr)'};
  gap: ${(p) => p.$gap ?? 20}px;
  align-items: ${(p) => p.$align ?? 'start'};
  > * { min-width: 0; }
  ${TABLET} { grid-template-columns: minmax(0, 1fr); }
`
/** Coluna de cards empilhados. */
export const Stack = styled.div<{ $gap?: number }>`
  display: flex;
  flex-direction: column;
  gap: ${(p) => p.$gap ?? 20}px;
  min-width: 0;
`
/** Coluna que acompanha a rolagem (ex.: detalhe do poço ao lado da fila). */
export const Sticky = styled(Stack)`
  position: sticky;
  top: 96px;
  ${TABLET} { position: static; }
`
