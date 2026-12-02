import styled from 'styled-components'
import { theme as t } from '../../theme/tokens'

/** Células padrão das tabelas: nome do poço em destaque com o campo embaixo, posição na fila e valor em R$. */
export const WellCell = styled.span`
  display: flex;
  flex-direction: column;
  gap: 2px;
  .name { display: flex; align-items: center; gap: 6px; }
  b { color: ${t.color.text}; font-size: 13px; font-weight: 700; letter-spacing: -0.01em; }
  small { max-width: 150px; overflow: hidden; text-overflow: ellipsis; color: ${t.color.subtle}; font-size: 10.5px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; }
`
export const Rank = styled.span`
  display: inline-grid;
  place-items: center;
  min-width: 24px;
  height: 24px;
  padding: 0 6px;
  border-radius: 8px;
  background: ${t.color.tint};
  color: ${t.color.muted};
  font-size: 11px;
  font-weight: 700;
`
export const Money = styled.span<{ $zero: boolean }>`
  font-weight: ${(p) => (p.$zero ? 400 : 700)};
  color: ${(p) => (p.$zero ? t.color.subtle : t.color.text)};
`
/** Texto longo e secundário (ex.: instalação): corta com reticências. */
export const Clip = styled.span`
  display: inline-block;
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  vertical-align: middle;
`
