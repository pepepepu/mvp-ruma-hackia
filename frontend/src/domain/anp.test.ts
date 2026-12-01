import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decodeFile, parseAnpCSV } from './anp'

/**
 * Leitura do CSV no navegador, usada só para a prévia antes do envio ao servidor.
 * O cálculo da fila e a junção de meses são testados no backend (backend/tests/queue.ts).
 */
const raw = readFileSync(new URL('./fixtures/anp-2026-09.csv', import.meta.url))
const text = decodeFile(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))

describe('prévia da importação da ANP', () => {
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
})
