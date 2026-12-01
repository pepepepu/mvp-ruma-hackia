/**
 * Leitura da exportação "Produção por Poço" da ANP (painel CDP, botão "Exportar p/ csv").
 *
 * Mesmas regras do frontend (src/domain/anp.ts), adaptadas para gerar uma linha por poço e mês:
 * - arquivo em UTF-8 ou Latin-1 (Windows-1252), separado por ponto e vírgula;
 * - números no formato brasileiro ("1.234,5" e ",0793");
 * - linhas repetidas do mesmo poço e mês (um poço em mais de um campo) são somadas;
 * - o campo principal é o de maior produção de petróleo.
 * Regras detalhadas em docs/regras-de-negocio.md.
 */

export const ANP_COLUMNS = {
  state: 'Estado',
  basin: 'Bacia',
  wellId: 'Nome Poço ANP',
  wellOperatorName: 'Nome Poço Operador',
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
  gasRoyalties: 'Volume Gás Royalties (m³/mês)',
  water: 'Água (bbl/dia)',
  installation: 'Instalação Destino',
  installationType: 'Tipo Instalação',
  hours: 'Tempo de Produção (hs por mês)',
  stream: 'Corrente',
  api: 'Grau API',
  updatedAt: 'Data de atualização',
} as const

export type AnpColumn = keyof typeof ANP_COLUMNS

const REQUIRED: AnpColumn[] = ['wellId', 'operator', 'field', 'period']

/** Um poço em um mês, já com as linhas repetidas somadas. */
export interface WellMonth {
  wellId: string
  period: string
  wellOperatorName: string
  state: string
  basin: string
  field: string
  fields: string[]
  operator: string
  contract: string
  installation: string
  installationType: string
  stream: string
  api: number | null
  oil: number
  condensate: number
  petroleum: number
  gasAssoc: number
  gasNonAssoc: number
  gasTotal: number
  gasRoyalties: number
  water: number
  hours: number
  sourceRows: number
}

export interface ParsedAnpFile {
  /** Meses encontrados no arquivo (AAAA-MM), em ordem. */
  periods: string[]
  /** Linhas de dados válidas (com poço e período). */
  rows: number
  /** Linhas ignoradas por não terem poço ou período válido. */
  skippedRows: number
  records: WellMonth[]
  /** Valor da coluna "Data de atualização" da ANP, como veio no arquivo. */
  anpUpdatedAt: string
}

export class AnpFormatError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AnpFormatError'
  }
}

export const normalizeHeader = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/["']/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/** Tenta UTF-8; se o arquivo não for UTF-8 válido, lê como Windows-1252 (o que a ANP exporta). */
export function decodeFile(buffer: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('windows-1252').decode(buffer)
  }
}

/** "1.234,5" → 1234.5 · ",0793" → 0.0793 · "12.5" → 12.5 · vazio ou inválido → 0. */
export function parseNumber(raw: string | undefined): number {
  const s = (raw ?? '').trim().replace(/%$/, '')
  if (!s) return 0
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s)
  return Number.isFinite(n) ? n : 0
}

/** "2026/10", "2026-10" e "10/2026" → "2026-10". Qualquer outro formato → "". */
export function toPeriod(raw: string): string {
  const s = raw.trim()
  let m = s.match(/^(\d{4})[/-](\d{1,2})/)
  if (m) return `${m[1]}-${m[2]!.padStart(2, '0')}`
  m = s.match(/^(\d{1,2})[/-](\d{4})$/)
  return m ? `${m[2]}-${m[1]!.padStart(2, '0')}` : ''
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

export function parseAnpCsv(text: string): ParsedAnpFile {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 2) throw new AnpFormatError('O arquivo está vazio.')

  const sep = lines[0]!.includes(';') ? ';' : ','
  const header = splitLine(lines[0]!, sep).map(normalizeHeader)
  const index = Object.fromEntries(
    (Object.keys(ANP_COLUMNS) as AnpColumn[]).map((k) => [k, header.indexOf(normalizeHeader(ANP_COLUMNS[k]))]),
  ) as Record<AnpColumn, number>

  const missing = REQUIRED.filter((k) => index[k] < 0).map((k) => ANP_COLUMNS[k])
  if (index.petroleum < 0 && index.oil < 0) missing.push(ANP_COLUMNS.petroleum)
  if (missing.length)
    throw new AnpFormatError(
      `Este arquivo não parece ser a exportação de Produção por Poço da ANP. Faltam as colunas: ${missing.join(', ')}.`,
    )

  const records = new Map<string, WellMonth>()
  const fieldShare = new Map<string, Map<string, number>>()
  const periods = new Set<string>()
  let anpUpdatedAt = ''
  let rows = 0
  let skippedRows = 0

  for (let i = 1; i < lines.length; i++) {
    const cells = splitLine(lines[i]!, sep)
    const get = (k: AnpColumn) => (index[k] >= 0 ? (cells[index[k]] ?? '').trim() : '')
    const wellId = get('wellId')
    const period = toPeriod(get('period'))
    if (!wellId || !period) {
      skippedRows++
      continue
    }
    rows++
    periods.add(period)
    anpUpdatedAt ||= get('updatedAt')

    const key = `${wellId}\u0000${period}`
    let r = records.get(key)
    if (!r) {
      const api = get('api')
      r = {
        wellId,
        period,
        wellOperatorName: get('wellOperatorName').replace(/\s+/g, ' '),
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
        oil: 0,
        condensate: 0,
        petroleum: 0,
        gasAssoc: 0,
        gasNonAssoc: 0,
        gasTotal: 0,
        gasRoyalties: 0,
        water: 0,
        hours: 0,
        sourceRows: 0,
      }
      records.set(key, r)
    }

    const oil = parseNumber(get('oil'))
    const condensate = parseNumber(get('condensate'))
    const petroleum = index.petroleum >= 0 ? parseNumber(get('petroleum')) : oil + condensate
    r.sourceRows++
    r.oil += oil
    r.condensate += condensate
    r.petroleum += petroleum
    r.gasAssoc += parseNumber(get('gasAssoc'))
    r.gasNonAssoc += parseNumber(get('gasNonAssoc'))
    r.gasTotal += parseNumber(get('gasTotal'))
    r.gasRoyalties += parseNumber(get('gasRoyalties'))
    r.water += parseNumber(get('water'))
    // Horas não se somam: o poço produziu no máximo as horas do mês, mesmo aparecendo em dois campos.
    r.hours = Math.max(r.hours, parseNumber(get('hours')))

    const field = get('field')
    if (field) {
      const shares = fieldShare.get(key) ?? new Map<string, number>()
      // O 1e-6 faz um campo sem produção ainda contar, para desempatar pela ordem de aparição.
      shares.set(field, (shares.get(field) ?? 0) + petroleum + 1e-6)
      fieldShare.set(key, shares)
    }
  }
  if (!rows) throw new AnpFormatError('Nenhuma linha de poço com período válido foi encontrada.')

  for (const [key, shares] of fieldShare) {
    const r = records.get(key)!
    const sorted = [...shares.entries()].sort((a, b) => b[1] - a[1])
    r.field = sorted[0]![0]
    r.fields = sorted.map(([f]) => f)
  }

  return {
    periods: [...periods].sort(),
    rows,
    skippedRows,
    records: [...records.values()],
    anpUpdatedAt,
  }
}
