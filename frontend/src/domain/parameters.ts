import type { ParameterDefinition, ParameterKey, ParametersState, ParameterUnit, ParameterValues } from '../api/types'
import { fmt } from './format'

const decimals = (n: number) => (Number.isInteger(n) ? 0 : Math.min(2, String(n).split('.')[1]?.length ?? 0))

/** Valor com a unidade, como aparece nos textos: 10 → "10%", 20 → "20 pontos", 517 → "R$ 517/bbl". */
export function formatParam(unit: ParameterUnit, value: number | string): string {
  if (typeof value === 'string') return value
  const n = fmt(value, decimals(value))
  switch (unit) {
    case 'percent':
      return `${n}%`
    case 'points':
      return `${n} ${value === 1 ? 'ponto' : 'pontos'}`
    case 'brl_per_bbl':
      return `R$ ${n}/bbl`
    case 'days':
      return `${n} ${value === 1 ? 'dia' : 'dias'}`
    case 'times':
      return `${n}×`
    case 'wells':
      return `${n} ${value === 1 ? 'poço' : 'poços'}`
    case 'months':
      return `${n} ${value === 1 ? 'mês' : 'meses'}`
    case 'km':
      return `${n} km`
    default:
      return n
  }
}

/** Sufixo curto mostrado ao lado do campo na tela de Parâmetros. */
export const UNIT_SUFFIX: Record<ParameterUnit, string> = {
  percent: '%',
  points: 'p.p.',
  brl_per_bbl: 'R$/bbl',
  days: 'dias',
  times: '×',
  wells: 'poços',
  months: 'meses',
  factor: '×',
  km: 'km',
  text: '',
}

export const definitionOf = (state: ParametersState, key: ParameterKey): ParameterDefinition | undefined =>
  state.definitions.find((d) => d.key === key)

/** Valor de um parâmetro já formatado com a unidade. */
export function paramText(state: ParametersState, key: ParameterKey): string {
  const def = definitionOf(state, key)
  return def ? formatParam(def.unit, state.values[key]) : String(state.values[key])
}

/**
 * Troca marcadores {chave} pelo valor atual do parâmetro, formatado. Usado nos textos da ajuda,
 * que assim acompanham o que está salvo. Sem parâmetros carregados, o marcador some do texto.
 */
export function fillParams(text: string, state: ParametersState | null): string {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => (state && key in state.values ? paramText(state, key as ParameterKey) : '…'))
}

/** Frações para os destaques das telas (os valores chegam em unidades de gente: 75 = 75%). */
export const fraction = (v: ParameterValues, key: 'uptimeBarLow' | 'fieldHealthyLow' | 'variationGap' | 'uptimeGap' | 'waterMargin' | 'observeDrop') => v[key] / 100
