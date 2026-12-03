import { decodeFile } from '../../seed/anp-csv.ts'

export interface ParsedLocation {
  key: string
  name: string
  latitude: number
  longitude: number
}

/**
 * Uma linha da Tabela de Poços da ANP. Só nome é obrigatório: um arquivo com apenas nome, latitude e longitude
 * (outra fonte de coordenadas) também é aceito, e os demais campos ficam vazios.
 */
export interface RegistryRow {
  key: string
  name: string
  latitude: number | null
  longitude: number | null
  situation: string
  category: string
  reclassification: string
  formation: string
  /** Profundidade em metros (sondador; na falta, medida ou vertical). null sem dado ou zero. */
  depth: number | null
  field: string
  basin: string
  operator: string
  state: string
  /** true em terra, false no mar, null sem a coluna. */
  onshore: boolean | null
}

export interface ParsedLocations {
  /** Poços com coordenada válida. */
  locations: ParsedLocation[]
  /** Todos os poços com nome válido, com ou sem coordenada. */
  registry: RegistryRow[]
  rows: number
  /** Linhas sem coordenada válida (continuam no cadastro, mas fora do mapa). */
  skipped: number
}

const plain = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/^﻿/, '')
    .trim()
    .toUpperCase()

export function wellKey(name: string): string {
  const tokens = plain(name).match(/[A-Z]+|\d+/g) ?? []
  return tokens.map((t) => (/^\d+$/.test(t) ? String(Number(t)) : t)).join('-')
}

function splitLine(line: string, sep: string): string[] {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!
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
  return out.map((v) => v.trim())
}

export function parseCoordinate(raw: string | undefined): number | null {
  const s = (raw ?? '').trim()
  if (!s) return null
  const negative = /^-/.test(s) || /[SWO]\s*$/i.test(s)
  if (/[:°º'"]/.test(s) || /\d\s+\d/.test(s)) {
    const parts = s.match(/\d+(?:[.,]\d+)?/g)
    if (!parts?.length) return null
    const [d, m = '0', sec = '0'] = parts.map((p) => p.replace(',', '.'))
    const value = Number(d) + Number(m) / 60 + Number(sec) / 3600
    return Number.isFinite(value) ? (negative ? -value : value) : null
  }
  const n = Number(s.replace(/\s/g, '').replace(/\.(?=.*[.,])/g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

const pick = (headers: string[], tests: RegExp[]) => {
  for (const t of tests) {
    const i = headers.findIndex((h) => t.test(h))
    if (i >= 0) return i
  }
  return -1
}

export function looksLikeLocations(firstLine: string): boolean {
  const h = plain(firstLine)
  return h.includes('LATITUDE') && h.includes('LONGITUDE')
}

export function parseLocations(content: Uint8Array | string): ParsedLocations {
  const text = typeof content === 'string' ? content : decodeFile(content)
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  const headerLine = lines[0] ?? ''
  if (!looksLikeLocations(headerLine)) throw new Error('O arquivo não tem colunas de latitude e longitude.')
  const sep = [';', ',', '\t'].sort((a, b) => headerLine.split(b).length - headerLine.split(a).length)[0]!
  const headers = splitLine(headerLine, sep).map(plain)
  const name = pick(headers, [/^POCO$/, /^NOME[ _]?POCO[ _]?ANP$/, /^NOME[ _]?POCO$/, /^POCO[ _]ANP$/, /POCO/])
  const lat = pick(headers, [/^LATITUDE[ _]BASE[ _]DD$/, /LATITUDE.*DD/, /^LATITUDE[ _]BASE/, /LATITUDE/])
  const lon = pick(headers, [/^LONGITUDE[ _]BASE[ _]DD$/, /LONGITUDE.*DD/, /^LONGITUDE[ _]BASE/, /LONGITUDE/])
  if (name < 0 || lat < 0 || lon < 0) throw new Error('Não achei as colunas do nome do poço, latitude e longitude.')
  const col = (tests: RegExp[]) => pick(headers, tests)
  const situation = col([/^SITUACAO$/])
  const category = col([/^CATEGORIA$/])
  const reclassification = col([/^RECLASSIFICACAO$/])
  const formation = col([/^GEOLOGIA[ _]FORMACAO[ _]FINAL$/])
  const depths = [col([/^PROFUNDIDADE[ _]SONDADOR[ _]M$/]), col([/^PROFUNDIDADE[ _]MEDIDA[ _]M$/]), col([/^PROFUNDIDADE[ _]VERTICAL[ _]M$/])].filter((i) => i >= 0)
  const field = col([/^CAMPO$/])
  const basin = col([/^BACIA$/])
  const operator = col([/^OPERADOR$/])
  const state = col([/^ESTADO$/])
  const terraMar = col([/^TERRA[ _]MAR$/])
  const cell = (cols: string[], i: number) => (i >= 0 ? (cols[i] ?? '').trim() : '')

  const byKey = new Map<string, RegistryRow>()
  let skipped = 0
  for (const line of lines.slice(1)) {
    const cols = splitLine(line, sep)
    const wellName = cols[name] ?? ''
    const key = wellKey(wellName)
    let latitude = parseCoordinate(cols[lat])
    let longitude = parseCoordinate(cols[lon])
    if (latitude === null || longitude === null || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || (latitude === 0 && longitude === 0)) {
      latitude = null
      longitude = null
      skipped++
    }
    if (!key) continue
    let depth: number | null = null
    for (const i of depths) {
      const d = parseCoordinate(cols[i])
      if (d !== null && d > 0) {
        depth = d
        break
      }
    }
    const tm = cell(cols, terraMar).toUpperCase()
    byKey.set(key, {
      key,
      name: wellName.trim(),
      latitude,
      longitude,
      situation: cell(cols, situation).toUpperCase(),
      category: cell(cols, category),
      reclassification: cell(cols, reclassification).toUpperCase(),
      formation: cell(cols, formation),
      depth,
      field: cell(cols, field),
      basin: cell(cols, basin),
      operator: cell(cols, operator),
      state: cell(cols, state),
      onshore: tm === 'T' ? true : tm === 'M' ? false : null,
    })
  }
  const registry = [...byKey.values()]
  const locations = registry
    .filter((r) => r.latitude !== null && r.longitude !== null)
    .map((r) => ({ key: r.key, name: r.name, latitude: r.latitude!, longitude: r.longitude! }))
  return { locations, registry, rows: lines.length - 1, skipped }
}
