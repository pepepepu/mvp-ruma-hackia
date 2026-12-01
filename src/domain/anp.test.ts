import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { analyze, statusOf } from './analysis'
import { decodeFile, mergeBase, parseAnpCSV, parseNumber, removePeriod } from './anp'

const raw = readFileSync(new URL('./fixtures/anp-2026-09.csv', import.meta.url))
const text = decodeFile(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))

function shifted(factor: (id: string) => number, period: string) {
  return text
    .split('\r\n')
    .map((line, i) => {
      if (!i || !line) return line
      const c = line.split(';')
      c[7] = period
      const f = factor(c[2])
      for (const k of [8, 10, 15]) c[k] = String(parseNumber(c[k]) / f).replace('.', ',')
      c[18] = '720'
      return c.join(';')
    })
    .join('\r\n')
}

describe('importação da ANP', () => {
  it('lê o arquivo em Latin-1 com acentos e números brasileiros', () => {
    const p = parseAnpCSV(text)
    expect(p.periods).toEqual(['2026-09'])
    expect(p.operators).toContain('PetroRecôncavo')
    const w = p.wells.find((x) => x.id === '7-BA-463D-BA')!
    expect(w.basin).toBe('Recôncavo')
    expect(w.months['2026-09'].petroleum).toBeCloseTo(16.9041)
    expect(w.months['2026-09'].gasTotal).toBeCloseTo(0.0083)
    expect(w.months['2026-09'].hours).toBe(704)
  })

  it('soma poços repetidos em vários campos e usa o campo principal', () => {
    const w = parseAnpCSV(text).wells.find((x) => x.id === '7-SDM-18-RN')!
    expect(w.months['2026-09'].petroleum).toBeCloseTo(1.9679 + 2.1465 + 5.7684)
    expect(w.field).toBe('SABIÁ DA MATA')
    expect(w.fields).toHaveLength(3)
  })

  it('explica quando o arquivo não é da ANP', () => {
    expect(() => parseAnpCSV('tipo;poco;m1\ncampo;1;2')).toThrow(/Nome Poço ANP/)
  })

  it('junta meses, substitui o mesmo mês e remove um mês', () => {
    const sep = parseAnpCSV(text)
    let base = mergeBase(null, sep, 'set.csv')
    base = mergeBase(base, parseAnpCSV(shifted(() => 1, '2026/08')), 'ago.csv')
    expect(base.periods).toEqual(['2026-08', '2026-09'])
    base = mergeBase(base, parseAnpCSV(text), 'set2.csv')
    expect(base.files.map((f) => f.name)).toEqual(['ago.csv', 'set2.csv'])
    expect(removePeriod(base, '2026-08')!.periods).toEqual(['2026-09'])
  })
})

describe('fila de investigação', () => {
  it('com um mês, prioriza paradas e mede a perda pelo tempo parado', () => {
    const base = mergeBase(null, parseAnpCSV(text), 'set.csv')
    const ranked = analyze(base, { operator: 'Petrobras', field: '' })
    expect(ranked.length).toBeGreaterThan(0)
    expect(ranked.every((r) => r.well.operator === 'Petrobras')).toBe(true)
    expect(ranked.every((r) => r.expected === null)).toBe(true)
    for (let i = 1; i < ranked.length; i++) expect(ranked[i - 1].loss).toBeGreaterThanOrEqual(ranked[i].loss)
    const partial = ranked.find((r) => r.hours > 0 && r.uptime < 0.9)
    if (partial) expect(partial.reasons.some((x) => x.kind === 'downtime')).toBe(true)
  })

  it('com dois meses, compara com o esperado e com os vizinhos da bacia', () => {
    const drop = '7-BA-463D-BA'
    let base = mergeBase(null, parseAnpCSV(shifted((id) => (id === drop ? 0.7 : 1), '2026/08')), 'ago.csv')
    base = mergeBase(base, parseAnpCSV(text), 'set.csv')
    const ranked = analyze(base, { operator: 'Petrobras', field: '' })
    const w = ranked.find((r) => r.id === drop)!
    expect(w.previous).toBeGreaterThan(w.petroleum)
    expect(w.dev!).toBeLessThan(-0.2)
    expect(w.state).toBe('Investigar')
    expect(statusOf(w, { [drop]: { status: 'Visitado', note: '' } })).toBe('Visitado')
    expect(w.peers.operators).toBeGreaterThan(0)
  })
})
