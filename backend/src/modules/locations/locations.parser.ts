import { decodeFile } from '../../seed/anp-csv.ts'

export interface ParsedLocation {
  key: string
  name: string
  latitude: number
  longitude: number
}

export interface ParsedLocations {
  locations: ParsedLocation[]
  rows: number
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

  const byKey = new Map<string, ParsedLocation>()
  let skipped = 0
  for (const line of lines.slice(1)) {
    const cols = splitLine(line, sep)
    const wellName = cols[name] ?? ''
    const latitude = parseCoordinate(cols[lat])
    const longitude = parseCoordinate(cols[lon])
    const key = wellKey(wellName)
    if (!key || latitude === null || longitude === null || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || (latitude === 0 && longitude === 0)) {
      skipped++
      continue
    }
    byKey.set(key, { key, name: wellName.trim(), latitude, longitude })
  }
  return { locations: [...byKey.values()], rows: lines.length - 1, skipped }
}
