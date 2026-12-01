import { readFileSync } from 'node:fs'
import { decodeFile, parseNumber } from '../../src/seed/anp-csv.ts'
import { importAnpFile } from '../../src/seed/importer.ts'
import { memoryDb } from './helpers.ts'

/** Amostra real da ANP (set/2026), a mesma usada nos testes do frontend. */
export const FIXTURE = readFileSync(new URL('../fixtures/anp-2026-09.csv', import.meta.url))
const text = decodeFile(FIXTURE)

/** Poço da Petrobras que, em ago/2026, produzia mais (cai cerca de 30% em set/2026). */
export const DROP = '7-BA-463D-BA'

/** Copia a amostra para outro mês, dividindo óleo, petróleo e água por factor(poço) e fixando 720 h. */
export function shifted(factor: (id: string) => number, period: string): Uint8Array {
  const out = text
    .split(/\r?\n/)
    .map((line, i) => {
      if (!i || !line) return line
      const c = line.split(';')
      c[7] = period
      const f = factor(c[2]!)
      for (const k of [8, 10, 15]) c[k] = String(parseNumber(c[k]) / f).replace('.', ',')
      c[18] = '720'
      return c.join(';')
    })
    .join('\r\n')
  return Buffer.from(out, 'latin1')
}

/** Banco com ago/2026 (o poço DROP produzia mais) e set/2026 (amostra real). */
export function twoMonthsDb() {
  const db = memoryDb()
  importAnpFile(db, 'ago.csv', shifted((id) => (id === DROP ? 0.7 : 1), '2026/08'))
  importAnpFile(db, 'set.csv', FIXTURE)
  return db
}
