import styled from 'styled-components'
import { t } from '../../theme/tokens'

/** Células padrão das tabelas: nome do poço com o campo embaixo, posição na fila e valor em R$. */
export const WellCell = styled.span`
  display: flex;
  flex-direction: column;
  gap: 3px;
  .name { display: flex; align-items: center; gap: 8px; }
  b { color: ${t.c.text}; font-size: 14px; font-weight: 600; letter-spacing: -0.015em; }
  small { max-width: 180px; overflow: hidden; text-overflow: ellipsis; color: ${t.c.muted}; font-size: 12px; font-weight: 500; }
`
/** Posição na fila: círculo neutro; na linha selecionada vira grafite. */
export const Rank = styled.span`
  display: inline-grid;
  place-items: center;
  min-width: 32px;
  height: 32px;
  padding: 0 6px;
  border-radius: ${t.radius.pill};
  background: ${t.c.sunken};
  color: ${t.c.text2};
  font-size: 12px;
  font-weight: 600;
  transition: background 0.25s ease, color 0.25s ease;
  tr.selected & { background: ${t.c.ink}; color: ${t.c.onInk}; }
`
export const Money = styled.span<{ $zero: boolean }>`
  font-weight: ${(p) => (p.$zero ? 400 : 600)};
  color: ${(p) => (p.$zero ? t.c.subtle : t.c.text)};
`
/** Valor fora do esperado: ganha o acento. */
export const Flag = styled.span<{ $on: boolean }>`
  color: ${(p) => (p.$on ? t.c.accentText : 'inherit')};
  font-weight: ${(p) => (p.$on ? 650 : 'inherit')};
`
/** Texto longo e secundário (ex.: instalação): corta com reticências. */
export const Clip = styled.span`
  display: inline-block;
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  vertical-align: middle;
`
