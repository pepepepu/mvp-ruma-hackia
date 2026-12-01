import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, describe, it } from 'node:test'
import { loadDataset } from '../src/modules/queue/queue.dataset.ts'
import { analyze, statusOf } from '../src/modules/queue/queue.engine.ts'
import { decodeFile, parseNumber } from '../src/seed/anp-csv.ts'
import { importAnpFile } from '../src/seed/importer.ts'
import { memoryDb, startApp } from './support/helpers.ts'

/** Amostra real da ANP (set/2026), a mesma usada nos testes do frontend. */
const FIXTURE = readFileSync(new URL('./fixtures/anp-2026-09.csv', import.meta.url))
const text = decodeFile(FIXTURE)
const DROP = '7-BA-463D-BA'

/** Copia a amostra para outro mês, dividindo óleo, petróleo e água por factor(poço) e fixando 720 h. */
function shifted(factor: (id: string) => number, period: string): Uint8Array {
  const out = text
    .split('\r\n')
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
function twoMonthsDb() {
  const db = memoryDb()
  importAnpFile(db, 'ago.csv', shifted((id) => (id === DROP ? 0.7 : 1), '2026/08'))
  importAnpFile(db, 'set.csv', FIXTURE)
  return db
}

describe('motor da fila (porte do frontend)', () => {
  it('com um mês, prioriza paradas e mede a perda pelo tempo parado', () => {
    const db = memoryDb()
    importAnpFile(db, 'set.csv', FIXTURE)
    const ranked = analyze(loadDataset(db), { operator: 'Petrobras', field: '' })
    assert.ok(ranked.length > 0)
    assert.ok(ranked.every((r) => r.well.operator === 'Petrobras'))
    assert.ok(ranked.every((r) => r.expected === null))
    for (let i = 1; i < ranked.length; i++) assert.ok(ranked[i - 1]!.loss >= ranked[i]!.loss)
    const partial = ranked.find((r) => r.hours > 0 && r.uptime < 0.9)
    if (partial) assert.ok(partial.reasons.some((x) => x.kind === 'downtime'))
  })

  it('com dois meses, compara com o esperado e com os vizinhos da bacia', () => {
    const ranked = analyze(loadDataset(twoMonthsDb()), { operator: 'Petrobras', field: '' })
    const w = ranked.find((r) => r.id === DROP)!
    assert.ok(w.previous! > w.petroleum)
    assert.ok(w.dev! < -0.2)
    assert.equal(w.state, 'Investigar')
    assert.equal(statusOf(w, new Map([[DROP, { status: 'Visitado' as const }]])), 'Visitado')
    assert.ok(w.peers.operators > 0)
  })
})

describe('API da fila e das decisões', () => {
  let api: Awaited<ReturnType<typeof startApp>>
  const Q = '/api/v1/queue?operator=Petrobras'

  before(async () => {
    api = await startApp(twoMonthsDb())
  })
  after(() => api.close())

  it('GET /queue/summary traz totais, campos e maiores perdas', async () => {
    const { status, body } = await api.get('/api/v1/queue/summary?operator=Petrobras')
    assert.equal(status, 200)
    assert.equal(body.period, '2026-09')
    assert.equal(body.previousPeriod, '2026-08')
    assert.ok(body.totals.wells > 0)
    const byStatus = Object.values(body.totals.byStatus as Record<string, number>).reduce((a, b) => a + b, 0)
    assert.equal(byStatus, body.totals.wells, 'cada poço conta em exatamente uma situação')
    assert.ok(body.totals.byStatus.Investigar >= 1)
    assert.ok(body.fields.length > 0)
    assert.equal(body.topLosses[0].wellId, body.firstWellId)
  })

  it('GET /queue pagina mantendo a posição da fila completa', async () => {
    const p1 = await api.get(`${Q}&pageSize=3`)
    assert.equal(p1.body.data.length, 3)
    assert.deepEqual(p1.body.data.map((r: any) => r.rank), [1, 2, 3])
    const p2 = await api.get(`${Q}&pageSize=3&page=2`)
    assert.deepEqual(p2.body.data.map((r: any) => r.rank), [4, 5, 6])
    assert.equal(p1.body.meta.total, p2.body.meta.total)

    const investigate = await api.get(`${Q}&status=Investigar`)
    assert.ok(investigate.body.data.every((r: any) => r.status === 'Investigar'))
    const drop = await api.get(`${Q}&search=${DROP.toLowerCase()}`)
    assert.equal(drop.body.meta.total, 1)
    assert.equal(drop.body.data[0].wellId, DROP)
    assert.ok(drop.body.data[0].rank >= 1)
    const field = drop.body.data[0].field
    const byField = await api.get(`${Q}&filterField=${encodeURIComponent(field)}`)
    assert.ok(byField.body.data.every((r: any) => r.field === field))
  })

  it('GET /queue valida operadora obrigatória e filtros', async () => {
    assert.equal((await api.get('/api/v1/queue')).status, 400)
    assert.equal((await api.get(`${Q}&status=Talvez`)).status, 400)
    assert.equal((await api.get(`${Q}&pageSize=999`)).status, 400)
  })

  it('GET /queue/wells/{id} traz série, vizinhos e motivos; 404 fora da fila', async () => {
    const { status, body } = await api.get(`/api/v1/queue/wells/${DROP}?operator=Petrobras`)
    assert.equal(status, 200)
    assert.equal(body.alert, 'Investigar')
    assert.deepEqual(body.series.map((s: any) => s.period), ['2026-08', '2026-09'])
    assert.ok(body.peers.count > 0)
    assert.ok(body.reasons.some((r: any) => r.kind === 'drop'))
    assert.ok(body.queueSize >= body.rank)
    const other = await api.get('/api/v1/queue/wells/NAO-EXISTE?operator=Petrobras')
    assert.equal(other.status, 404)
  })

  it('GET /wells/{id}/neighbors pagina os vizinhos de outras operadoras', async () => {
    const { body } = await api.get(`/api/v1/wells/${DROP}/neighbors?pageSize=2`)
    assert.equal(body.basin, 'Recôncavo')
    assert.ok(body.peers.data.length <= 2)
    assert.ok(body.peers.data.every((p: any) => p.operator !== 'Petrobras'))
    assert.ok(body.operators.length > 0)
  })

  it('GET /queue/wells e /fields listam opções para os seletores', async () => {
    const wells = await api.get('/api/v1/queue/wells?operator=Petrobras')
    assert.deepEqual(wells.body.data.slice(0, 2).map((w: any) => w.rank), [1, 2])
    const fields = await api.get('/api/v1/fields?operator=Petrobras')
    assert.ok(fields.body.data.length > 0)
  })

  it('decisões seguem as regras e mudam a situação na fila', async () => {
    const url = `/api/v1/decisions/${DROP}`
    const missingNote = await api.put(url, { status: 'Descartado' })
    assert.equal(missingNote.status, 400)
    const notScheduled = await api.put(url, { status: 'Visitado', note: 'ok' })
    assert.equal(notScheduled.status, 409)

    const visit = await api.put(url.toLowerCase(), { status: 'Visita marcada' })
    assert.equal(visit.status, 200)
    assert.equal(visit.body.wellId, DROP, 'usa o código do poço como está no banco')
    assert.equal(visit.body.period, '2026-09')
    assert.equal((await api.put(url, { status: 'Descartado', note: 'x' })).status, 409, 'precisa reabrir antes')

    const decided = await api.get(`${Q}&status=decided`)
    assert.deepEqual(decided.body.data.map((r: any) => [r.wellId, r.status, r.alert]), [[DROP, 'Visita marcada', 'Investigar']])

    const done = await api.put(url, { status: 'Visitado', note: 'Bomba trocada' })
    assert.equal(done.body.status, 'Visitado')
    assert.equal((await api.del(url)).status, 204)
    assert.equal((await api.del(url)).status, 204, 'reabrir é idempotente')
    const reopened = await api.get(`/api/v1/queue/wells/${DROP}?operator=Petrobras`)
    assert.equal(reopened.body.status, 'Investigar')
    assert.equal(reopened.body.decision, null)

    assert.equal((await api.put('/api/v1/decisions/NAO-EXISTE', { status: 'Visita marcada' })).status, 404)
    assert.equal((await api.put(url, { status: 'Talvez' })).status, 400)
  })

  it('GET /queue/export.csv baixa a fila completa no formato da ANP', async () => {
    const { status, body, headers } = await api.get('/api/v1/queue/export.csv?operator=Petrobras')
    assert.equal(status, 200)
    assert.match(headers.get('content-disposition')!, /attachment; filename="?ruma-fila-petrobras-2026-09\.csv"?$/)
    const lines = (body as string).replace(/^\uFEFF/, '').split('\r\n')
    assert.match(lines[0]!, /^Posição;Estado;Bacia;Nome Poço ANP/)
    const summary = await api.get('/api/v1/queue/summary?operator=Petrobras')
    assert.equal(lines.length - 1, summary.body.totals.wells)
  })
})

describe('API de importação', () => {
  it('envia CSV, ignora repetido, recusa inválido, remove mês e recalcula a fila', async () => {
    const api = await startApp(memoryDb())
    try {
      const first = await api.upload('/api/v1/imports?fileName=set.csv', FIXTURE)
      assert.equal(first.status, 201)
      assert.deepEqual(first.body.periods, ['2026-09'])
      const before = await api.get('/api/v1/queue/summary?operator=Petrobras')
      assert.equal(before.body.previousPeriod, null)

      assert.equal((await api.upload('/api/v1/imports?fileName=copia.csv', FIXTURE)).body.status, 'skipped')
      const invalid = await api.upload('/api/v1/imports?fileName=x.csv', Buffer.from('a;b\n1;2'))
      assert.equal(invalid.status, 422)
      assert.equal(invalid.body.error.code, 'INVALID_FILE')
      assert.equal((await api.upload('/api/v1/imports?fileName=../x.csv', FIXTURE)).status, 400)

      await api.upload('/api/v1/imports?fileName=ago.csv', shifted(() => 1, '2026/08'))
      const after = await api.get('/api/v1/queue/summary?operator=Petrobras')
      assert.equal(after.body.previousPeriod, '2026-08', 'a fila em cache foi recalculada com o mês novo')

      assert.equal((await api.del('/api/v1/periods/2026-08')).status, 204)
      assert.equal((await api.del('/api/v1/periods/2026-08')).status, 404)
      const periods = await api.get('/api/v1/periods')
      assert.deepEqual(periods.body.data.map((p: any) => p.period), ['2026-09'])
    } finally {
      await api.close()
    }
  })
})
