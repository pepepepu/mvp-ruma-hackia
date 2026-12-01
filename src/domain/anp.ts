import type { AnpBase, AnpWell, MonthRecord } from './types'

export const ANP_CDP_URL =
  'https://cdp.anp.gov.br/ords/r/cdp_apex/consulta-dados-publicos-cdp/consulta-produ%C3%A7%C3%A3o-por-po%C3%A7o'

export const ANP_COLUMNS = {
  state: 'Estado',
  basin: 'Bacia',
  id: 'Nome Poço ANP',
  operatorName: 'Nome Poço Operador',
  field: 'Campo',
  operator: 'Operador',
  contract: 'Número do Contrato',
  period: 'Período',
  oil: 'Óleo (bbl/dia)',
  condensate: 'Condensado (bbl/dia)',
  petroleum: 'Petróleo (bbl/dia)',
  gasAssoc: 'Gás Natural (Mm³/dia) Assoc',
  gasNonAssoc: 'Gás Natural (Mm³/dia) N Assoc',
  gasTotal: 'Gás Natural (Mm³/dia) Total',
  water: 'Água (bbl/dia)',
  installation: 'Instalação Destino',
  installationType: 'Tipo Instalação',
  hours: 'Tempo de Produção (hs por mês)',
  stream: 'Corrente',
  api: 'Grau API',
  updatedAt: 'Data de atualização',
} as const

type Column = keyof typeof ANP_COLUMNS
const REQUIRED: Column[] = ['id', 'operator', 'field', 'period']

export const normalizeHeader = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/["']/g, '')
    .replace(/\s+/g, ' ')
    .trim()

export function decodeFile(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('windows-1252').decode(buffer)
  }
}

export function parseNumber(raw: string | undefined): number {
  const s = (raw ?? '').trim().replace(/%$/, '')
  if (!s) return 0
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s)
  return Number.isFinite(n) ? n : 0
}

function splitLine(line: string, sep: string): string[] {
  if (!line.includes('"')) return line.split(sep)
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"'
        i++
      } else quoted = !quoted
    } else if (c === sep && !quoted) {
      out.push(cur)
      cur = ''
    } else cur += c
  }
  out.push(cur)
  return out
}

export interface ParsedFile {
  periods: string[]
  rows: number
  wells: AnpWell[]
  operators: string[]
  basins: string[]
  updatedAt: string
}

const toPeriod = (raw: string) => {
  const s = raw.trim()
  let m = s.match(/^(\d{4})[/-](\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}`
  m = s.match(/^(\d{1,2})[/-](\d{4})$/)
  return m ? `${m[2]}-${m[1].padStart(2, '0')}` : ''
}

const emptyMonth = (): MonthRecord => ({ oil: 0, condensate: 0, petroleum: 0, gasAssoc: 0, gasNonAssoc: 0, gasTotal: 0, water: 0, hours: 0 })

export function parseAnpCSV(text: string): ParsedFile {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 2) throw Error('O arquivo está vazio.')
  const sep = lines[0].includes(';') ? ';' : ','
  const header = splitLine(lines[0], sep).map(normalizeHeader)
  const index = Object.fromEntries(
    (Object.keys(ANP_COLUMNS) as Column[]).map((k) => [k, header.indexOf(normalizeHeader(ANP_COLUMNS[k]))]),
  ) as Record<Column, number>
  const missing = REQUIRED.filter((k) => index[k] < 0)
  if (index.petroleum < 0 && index.oil < 0) missing.push('petroleum')
  if (missing.length)
    throw Error(
      'Este arquivo não parece ser a exportação de Produção por Poço da ANP. Faltam as colunas: ' +
        missing.map((k) => ANP_COLUMNS[k]).join(', ') + '.',
    )

  const wells = new Map<string, AnpWell>()
  const fieldShare = new Map<string, Map<string, number>>()
  const periods = new Set<string>()
  let updatedAt = ''
  let rows = 0

  for (let i = 1; i < lines.length; i++) {
    const c = splitLine(lines[i], sep)
    const get = (k: Column) => (index[k] >= 0 ? (c[index[k]] ?? '').trim() : '')
    const id = get('id')
    const period = toPeriod(get('period'))
    if (!id || !period) continue
    if (['__proto__', 'constructor', 'prototype'].includes(id)) continue
    rows++
    periods.add(period)
    updatedAt ||= get('updatedAt')
    const key = id
    let w = wells.get(key)
    if (!w) {
      const api = get('api')
      w = {
        id,
        operatorName: get('operatorName').replace(/\s+/g, ' '),
        state: get('state'),
        basin: get('basin'),
        field: get('field'),
        fields: [],
        operator: get('operator'),
        contract: get('contract'),
        installation: get('installation'),
        installationType: get('installationType'),
        stream: get('stream'),
        api: api ? parseNumber(api) : null,
        months: {},
      }
      wells.set(key, w)
    }
    const m = (w.months[period] ??= emptyMonth())
    const oil = parseNumber(get('oil'))
    const condensate = parseNumber(get('condensate'))
    const petroleum = index.petroleum >= 0 ? parseNumber(get('petroleum')) : oil + condensate
    m.oil += oil
    m.condensate += condensate
    m.petroleum += petroleum
    m.gasAssoc += parseNumber(get('gasAssoc'))
    m.gasNonAssoc += parseNumber(get('gasNonAssoc'))
    m.gasTotal += parseNumber(get('gasTotal'))
    m.water += parseNumber(get('water'))
    m.hours = Math.max(m.hours, parseNumber(get('hours')))
    const field = get('field')
    if (field) {
      const shares = fieldShare.get(key) ?? new Map<string, number>()
      shares.set(field, (shares.get(field) ?? 0) + petroleum + 1e-6)
      fieldShare.set(key, shares)
    }
  }
  if (!rows) throw Error('Nenhuma linha de poço com período válido foi encontrada.')

  for (const [key, shares] of fieldShare) {
    const w = wells.get(key)!
    const sorted = [...shares.entries()].sort((a, b) => b[1] - a[1])
    w.field = sorted[0][0]
    w.fields = sorted.map(([f]) => f)
  }
  const list = [...wells.values()]
  return {
    periods: [...periods].sort(),
    rows,
    wells: list,
    operators: [...new Set(list.map((w) => w.operator))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    basins: [...new Set(list.map((w) => w.basin))].sort(),
    updatedAt,
  }
}

export function mergeBase(base: AnpBase | null, parsed: ParsedFile, fileName: string, now = new Date()): AnpBase {
  const replaced = new Set(parsed.periods)
  const map = new Map<string, AnpWell>()
  for (const w of base?.wells ?? []) {
    const months = Object.fromEntries(Object.entries(w.months).filter(([p]) => !replaced.has(p)))
    if (Object.keys(months).length) map.set(w.id, { ...w, months })
  }
  for (const w of parsed.wells) {
    const old = map.get(w.id)
    map.set(w.id, old ? { ...old, ...w, months: { ...old.months, ...w.months } } : w)
  }
  const files = [
    ...(base?.files ?? []).filter((f) => !replaced.has(f.period)),
    ...parsed.periods.map((period) => ({
      name: fileName,
      period,
      rows: parsed.rows,
      wells: parsed.wells.filter((w) => w.months[period]).length,
      importedAt: now.toISOString(),
    })),
  ].sort((a, b) => a.period.localeCompare(b.period))
  const wells = [...map.values()]
  return {
    wells,
    periods: [...new Set(wells.flatMap((w) => Object.keys(w.months)))].sort(),
    files,
    updatedAt: parsed.updatedAt || base?.updatedAt || '',
  }
}

export function removePeriod(base: AnpBase, period: string): AnpBase | null {
  const wells = base.wells
    .map((w) => ({ ...w, months: Object.fromEntries(Object.entries(w.months).filter(([p]) => p !== period)) }))
    .filter((w) => Object.keys(w.months).length)
  if (!wells.length) return null
  return {
    ...base,
    wells,
    periods: base.periods.filter((p) => p !== period),
    files: base.files.filter((f) => f.period !== period),
  }
}

export function operatorsOf(base: AnpBase) {
  const count = new Map<string, number>()
  for (const w of base.wells) count.set(w.operator, (count.get(w.operator) ?? 0) + 1)
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([name, wells]) => ({ name, wells }))
}

export function fieldsOf(base: AnpBase, operator: string) {
  return [...new Set(base.wells.filter((w) => w.operator === operator).map((w) => w.field))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
}
