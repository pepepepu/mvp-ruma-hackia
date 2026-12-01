/** Exportação da fila em CSV: colunas da ANP mais as do Ruma. Porte de frontend/src/domain/export.ts. */
import { ANP_COLUMNS } from '../../seed/anp-csv.ts'
import type { QueueItem } from './queue.types.ts'

const num = (n: number | null, d = 4) => (n === null ? '' : n.toFixed(d).replace(/\.?0+$/, '').replace('.', ','))
const cell = (s: string | number) => {
  const v = String(s)
  return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v
}

const HEADER = [
  'Posição',
  ANP_COLUMNS.state,
  ANP_COLUMNS.basin,
  ANP_COLUMNS.wellId,
  ANP_COLUMNS.wellOperatorName,
  ANP_COLUMNS.field,
  ANP_COLUMNS.operator,
  ANP_COLUMNS.period,
  ANP_COLUMNS.petroleum,
  ANP_COLUMNS.water,
  ANP_COLUMNS.gasTotal,
  ANP_COLUMNS.hours,
  'BSW (%)',
  'Tempo produzindo (%)',
  'Petróleo esperado (bbl/dia)',
  'Desvio (%)',
  'Perda estimada (bbl/dia)',
  'Perda estimada (R$/mês)',
  'Situação',
  'Motivos',
  'Observação',
]

/** CSV separado por ponto e vírgula, números com vírgula decimal, quebra de linha CRLF (abre direto no Excel). */
export function queueCsv(items: QueueItem[]): string {
  const rows = items.map((r) => [
    r.rank,
    r.state,
    r.basin,
    r.wellId,
    r.wellOperatorName,
    r.field,
    r.operator,
    r.period.replace('-', '/'),
    num(r.petroleum),
    num(r.water),
    num(r.gas),
    num(r.hours, 0),
    num(r.bsw === null ? null : r.bsw * 100, 1),
    num(r.uptime * 100, 1),
    num(r.expected),
    num(r.dev === null ? null : r.dev * 100, 1),
    num(r.lossBbl),
    r.loss,
    r.status,
    r.reasons.map((x) => x.text).join(' '),
    r.decision?.note ?? '',
  ])
  return [HEADER, ...rows].map((row) => row.map(cell).join(';')).join('\r\n')
}
