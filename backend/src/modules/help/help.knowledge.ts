import { PARAM_DEFINITIONS, type ParamUnit, type ParamValues } from '../parameters/parameters.definitions.ts'
import type { HelpTopic } from './help.dataset.ts'

const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })

/** Valor com a unidade, igual ao frontend (domain/parameters.ts): 10 → "10%", 517 → "R$ 517/bbl". */
export function formatParam(unit: ParamUnit, value: number | string): string {
  if (typeof value === 'string') return value
  const n = fmt(value)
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

const UNITS = new Map<string, ParamUnit>(PARAM_DEFINITIONS.map((d) => [d.key, d.unit]))

/** Troca {chave} pelo valor salvo do parâmetro. Chave desconhecida fica como está. */
export function fillParams(text: string, values: ParamValues): string {
  return text.replace(/\{(\w+)\}/g, (all, key: string) => {
    const unit = UNITS.get(key)
    return unit && key in values ? formatParam(unit, values[key as keyof ParamValues]) : all
  })
}

/** O dataset inteiro como texto, com os parâmetros atuais: é a base de conceitos que a IA pode usar. */
export function knowledgeText(topics: readonly HelpTopic[], values: ParamValues): string {
  return topics.map((t) => `P: ${t.question}\nR: ${t.answer.map((a) => fillParams(a, values)).join(' ')}`).join('\n\n')
}

/** Parâmetros atuais da fila, um por linha, com rótulo e unidade. */
export function parametersText(values: ParamValues): string {
  return PARAM_DEFINITIONS.filter((d) => d.group !== 'advanced' || d.section === 'calculation')
    .map((d) => `- ${d.label}: ${formatParam(d.unit, values[d.key as keyof ParamValues])}`)
    .join('\n')
}
