import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { AnpFormatError, decodeFile, parseAnpCsv, parseNumber, toPeriod } from '../src/seed/anp-csv.ts'
import { bswOf, uptimeOf } from '../src/modules/production/production.metrics.ts'
import { anpCsv } from './support/helpers.ts'

describe('leitura do CSV da ANP', () => {
  it('lê números no formato brasileiro', () => {
    assert.equal(parseNumber('1.234,5'), 1234.5)
    assert.equal(parseNumber(',0793'), 0.0793)
    assert.equal(parseNumber('12.5'), 12.5)
    assert.equal(parseNumber(''), 0)
    assert.equal(parseNumber('abc'), 0)
  })

  it('normaliza o período para AAAA-MM', () => {
    assert.equal(toPeriod('2026/10'), '2026-10')
    assert.equal(toPeriod('2026-1'), '2026-01')
    assert.equal(toPeriod('10/2026'), '2026-10')
    assert.equal(toPeriod('outubro'), '')
  })

  it('decodifica Latin-1 com acentos', () => {
    const parsed = parseAnpCsv(decodeFile(anpCsv([{ well: 'P-1', period: '2026/10', oil: '10,5', basin: 'Recôncavo' }])))
    assert.equal(parsed.records[0]!.basin, 'Recôncavo')
    assert.equal(parsed.records[0]!.petroleum, 10.5)
    assert.equal(parsed.records[0]!.gasTotal, 0.5)
    assert.equal(parsed.records[0]!.api, 30.5)
    assert.equal(parsed.anpUpdatedAt, '01/12/2026')
  })

  it('soma linhas do mesmo poço e mês e escolhe o campo de maior produção', () => {
    const parsed = parseAnpCsv(
      decodeFile(
        anpCsv([
          { well: 'P-1', period: '2026/10', oil: '2', water: '1', hours: '300', field: 'MENOR' },
          { well: 'P-1', period: '2026/10', oil: '8', water: '3', hours: '700', field: 'MAIOR' },
        ]),
      ),
    )
    assert.equal(parsed.records.length, 1)
    const r = parsed.records[0]!
    assert.equal(r.petroleum, 10)
    assert.equal(r.water, 4)
    assert.equal(r.hours, 700, 'horas usam o maior valor, não a soma')
    assert.equal(r.field, 'MAIOR')
    assert.deepEqual(r.fields, ['MAIOR', 'MENOR'])
    assert.equal(r.sourceRows, 2)
  })

  it('separa o mesmo poço em meses diferentes', () => {
    const parsed = parseAnpCsv(
      decodeFile(anpCsv([{ well: 'P-1', period: '2026/09', oil: '1' }, { well: 'P-1', period: '2026/10', oil: '2' }])),
    )
    assert.deepEqual(parsed.periods, ['2026-09', '2026-10'])
    assert.equal(parsed.records.length, 2)
  })

  it('explica quando o arquivo não é da ANP', () => {
    assert.throws(() => parseAnpCsv('a;b;c\n1;2;3'), (err: unknown) => {
      assert.ok(err instanceof AnpFormatError)
      assert.match(err.message, /Nome Poço ANP/)
      return true
    })
    assert.throws(() => parseAnpCsv(''), /vazio/)
  })
})

describe('métricas derivadas', () => {
  it('BSW é água sobre o fluido total', () => {
    assert.equal(bswOf(25, 75), 0.75)
    assert.equal(bswOf(0, 0), null)
  })

  it('tempo produzindo usa os dias reais do mês e fica entre 0 e 1', () => {
    assert.equal(uptimeOf(744, '2026-10'), 1)
    assert.equal(uptimeOf(336, '2026-02'), 0.5)
    assert.equal(uptimeOf(9999, '2026-02'), 1)
  })
})
