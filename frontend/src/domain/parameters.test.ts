import { describe, expect, it } from 'vitest'
import type { ParametersState } from '../api/types'
import { findTopic } from './help'
import { HELP_TOPICS } from '../../../backend/src/modules/help/help.dataset.ts'
import { fillParams, formatParam } from './parameters'

const state = {
  values: { investigateDrop: 12.5, barrelPrice: 517, lossDays: 30, uptimeGap: 20, barrelPriceNote: 'Brent de teste.' },
  definitions: [
    { key: 'investigateDrop', unit: 'percent', type: 'number' },
    { key: 'barrelPrice', unit: 'brl_per_bbl', type: 'number' },
    { key: 'lossDays', unit: 'days', type: 'number' },
    { key: 'uptimeGap', unit: 'points', type: 'number' },
    { key: 'barrelPriceNote', unit: 'text', type: 'text' },
  ],
} as unknown as ParametersState

describe('parâmetros na interface', () => {
  it('formata cada unidade como aparece nos textos', () => {
    expect(formatParam('percent', 3.5)).toBe('3,5%')
    expect(formatParam('points', 20)).toBe('20 pontos')
    expect(formatParam('brl_per_bbl', 517)).toBe('R$ 517/bbl')
    expect(formatParam('brl_per_bbl', 516.92)).toBe('R$ 516,92/bbl')
    expect(formatParam('days', 1)).toBe('1 dia')
    expect(formatParam('times', 3)).toBe('3×')
    expect(formatParam('factor', 0.85)).toBe('0,85')
  })

  it('preenche os marcadores da ajuda com os valores salvos', () => {
    expect(fillParams('Queda de {investigateDrop}; perda × {lossDays} × {barrelPrice}. {barrelPriceNote}', state)).toBe(
      'Queda de 12,5%; perda × 30 dias × R$ 517/bbl. Brent de teste.',
    )
    expect(fillParams('{uptimeGap} abaixo', state)).toBe('20 pontos abaixo')
  })

  it('sem parâmetros carregados, o marcador não aparece cru', () => {
    expect(fillParams('Queda de {investigateDrop}', null)).toBe('Queda de …')
  })

  it('a ajuda leva quem quer ajustar limites para a tela de Parâmetros', () => {
    expect(findTopic('como ajusto os parâmetros da fila', HELP_TOPICS)?.id).toBe('parameters')
    expect(findTopic('quero calibrar os limites', HELP_TOPICS)?.id).toBe('parameters')
    expect(findTopic('como calcula a perda em reais', HELP_TOPICS)?.id).toBe('loss')
  })
})
