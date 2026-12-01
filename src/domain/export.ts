import { statusOf } from './analysis'
import { ANP_COLUMNS } from './anp'
import type { Decisions, RankedWell } from './types'

const num = (n: number | null, d = 4) => (n === null ? '' : n.toFixed(d).replace(/\.?0+$/, '').replace('.', ','))
const cell = (s: string | number) => {
  const v = String(s)
  return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v
}

export function queueCSV(ranked: RankedWell[], decisions: Decisions): string {
  const header = [
    'Posição',
    ANP_COLUMNS.state,
    ANP_COLUMNS.basin,
    ANP_COLUMNS.id,
    ANP_COLUMNS.operatorName,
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
  const rows = ranked.map((r, i) => [
    i + 1,
    r.well.state,
    r.well.basin,
    r.id,
    r.well.operatorName,
    r.well.field,
    r.well.operator,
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
    statusOf(r, decisions),
    r.reasons.map((x) => x.text).join(' '),
    decisions[r.id]?.note ?? '',
  ])
  return [header, ...rows].map((row) => row.map(cell).join(';')).join('\r\n')
}

export function saveFile(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(['﻿', text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
