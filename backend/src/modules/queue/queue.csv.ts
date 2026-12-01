/** Exportação da fila em CSV: colunas da ANP mais as do Ruma. Porte de frontend/src/domain/export.ts. */
import { ANP_COLUMNS } from '../../seed/anp-csv.ts'
import type { QueueItem } from './queue.types.ts'

const num = (n: number | null, d = 4) => (n === null ? '' : n.toFixed(d).replace(/\.?0+$/, '').replace('.', ','))
const cell = (s: string | number) => {
  const v = String(s)
  return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v
}

const SOURCE_LABEL = { curve: 'Curva de declínio', previous: 'Último mês × parecidos', current: 'Sem histórico (só horas paradas)', typical: 'Curva-tipo dos parecidos' } as const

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
  'Vazão por dia produzido (bbl/dia)',
  'Vazão esperada (bbl/dia produzido)',
  'Base do esperado',
  'Petróleo esperado (bbl/dia)',
  'Desvio da vazão (%)',
  'Perda por vazão (bbl/dia)',
  'Perda por horas paradas (bbl/dia)',
  'Perda estimada (bbl/dia)',
  'R$ em risco (R$/mês)',
  'R$ em risco ajustado (ordem da fila)',
  'Confiança',
  'Motivo da confiança',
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
    num(r.rate),
    num(r.expectedRate),
    r.expectedSource ? SOURCE_LABEL[r.expectedSource] : '',
    num(r.expected),
    num(r.dev === null ? null : r.dev * 100, 1),
    num(r.rateLossBbl),
    num(r.downtimeLossBbl),
    num(r.lossBbl),
    r.loss,
    r.adjustedLoss,
    r.confianca,
    r.motivo_confianca ?? '',
    r.status,
    r.reasons.map((x) => x.text).join(' '),
    r.decision?.note ?? '',
  ])
  return [HEADER, ...rows].map((row) => row.map(cell).join(';')).join('\r\n')
}
