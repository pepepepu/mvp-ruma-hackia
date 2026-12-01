import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { readDataVersion } from '../src/database/data-version.ts'
import { importAnpFile, removePeriod } from '../src/seed/importer.ts'
import { anpCsv, memoryDb, startApp } from './support/helpers.ts'

describe('carga dos CSVs', () => {
  it('ignora um arquivo com conteúdo já importado', () => {
    const db = memoryDb()
    const csv = anpCsv([{ well: 'P-1', period: '2026/10', oil: '5' }])
    assert.equal(importAnpFile(db, 'a.csv', csv).status, 'imported')
    const again = importAnpFile(db, 'copia.csv', csv)
    assert.equal(again.status, 'skipped')
    assert.match(again.reason!, /a\.csv/)
  })

  it('um mês reimportado substitui o anterior por completo e marca o arquivo antigo como substituído', () => {
    const db = memoryDb()
    const v1 = anpCsv([{ well: 'P-1', period: '2026/10', oil: '5' }, { well: 'P-2', period: '2026/10', oil: '7' }])
    importAnpFile(db, 'v1.csv', v1)
    const r = importAnpFile(db, 'v2.csv', anpCsv([{ well: 'P-1', period: '2026/10', oil: '9' }]))
    assert.deepEqual(r.replacedPeriods, ['2026-10'])
    const rows = db.prepare('SELECT well_id, petroleum FROM well_production ORDER BY well_id').all()
    assert.deepEqual(rows.map((x) => [x.well_id, x.petroleum]), [['P-1', 9]], 'P-2 sai porque não está na versão nova')
    const files = db.prepare('SELECT file_name, superseded_at IS NOT NULL AS superseded FROM source_files ORDER BY id').all()
    assert.deepEqual(files.map((f) => [f.file_name, f.superseded]), [['v1.csv', 1], ['v2.csv', 0]])

    // Na próxima carga, a versão antiga (ainda na pasta) não pode voltar a valer.
    const again = importAnpFile(db, 'v1.csv', v1)
    assert.equal(again.status, 'skipped')
    assert.match(again.reason!, /substituído/)
    assert.equal(db.prepare("SELECT petroleum FROM well_production WHERE well_id = 'P-1'").get()!.petroleum, 9)
  })

  it('remover um mês apaga os registros e libera o arquivo para ser importado de novo', () => {
    const db = memoryDb()
    const csv = anpCsv([{ well: 'P-1', period: '2026/09', oil: '5' }])
    importAnpFile(db, 'set.csv', csv)
    importAnpFile(db, 'out.csv', anpCsv([{ well: 'P-1', period: '2026/10', oil: '6' }]))
    const version = readDataVersion(db)
    assert.equal(removePeriod(db, '2026-09'), 1)
    assert.equal(removePeriod(db, '2026-09'), 0, 'mês que não existe: nada a remover')
    assert.ok(readDataVersion(db) > version, 'a versão dos dados muda para a fila ser recalculada')
    assert.deepEqual(db.prepare('SELECT DISTINCT period FROM well_production').all().map((r) => r.period), ['2026-10'])
    assert.equal(importAnpFile(db, 'set.csv', csv).status, 'imported')
  })

  it('um arquivo inválido não grava nada', () => {
    const db = memoryDb()
    const r = importAnpFile(db, 'ruim.csv', Buffer.from('x;y\n1;2'))
    assert.equal(r.status, 'failed')
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM source_files').get()!.n, 0)
  })
})

describe('API', () => {
  let api: Awaited<ReturnType<typeof startApp>>

  before(async () => {
    const db = memoryDb()
    importAnpFile(
      db,
      '2026_09.csv',
      anpCsv([
        { well: 'P-1', period: '2026/09', oil: '10', water: '10', hours: '720' },
        { well: 'P-2', period: '2026/09', oil: '4', hours: '360', operator: 'Outra', basin: 'Potiguar', state: 'Rio Grande do Norte' },
      ]),
    )
    importAnpFile(
      db,
      '2026_10.csv',
      anpCsv([
        { well: 'P-1', period: '2026/10', oil: '8', water: '12', hours: '744' },
        { well: 'P-1', period: '2026/10', oil: '1', field: 'CAMPO B', hours: '100' },
        { well: 'P-2', period: '2026/10', oil: '0', hours: '0', operator: 'Outra', basin: 'Potiguar', state: 'Rio Grande do Norte' },
        { well: 'P-3', period: '2026/10', oil: '20', hours: '744' },
      ]),
    )
    api = await startApp(db)
  })
  after(() => api.close())

  it('GET /health informa o estado do banco', async () => {
    const { status, body } = await api.get('/health')
    assert.equal(status, 200)
    assert.equal(body.status, 'ok')
    assert.deepEqual(body.database, { records: 5, wells: 3, periods: 2, latestPeriod: '2026-10' })
  })

  it('GET /api/v1/production pagina e ordena por mês desc por padrão', async () => {
    const { status, body } = await api.get('/api/v1/production?pageSize=2')
    assert.equal(status, 200)
    assert.deepEqual(body.meta, { page: 1, pageSize: 2, total: 5, totalPages: 3, period: null })
    assert.deepEqual(body.data.map((r: any) => [r.period, r.wellId]), [['2026-10', 'P-1'], ['2026-10', 'P-2']])
  })

  it('period=latest resolve o mês mais recente e traz as métricas', async () => {
    const { body } = await api.get('/api/v1/production?period=latest&wellId=p-1')
    assert.equal(body.meta.period, '2026-10')
    const r = body.data[0]
    assert.equal(r.petroleum, 9)
    assert.equal(r.hours, 744)
    assert.equal(r.bsw, 0.571429)
    assert.equal(r.uptime, 1)
    assert.equal(r.field, 'CAMPO A')
    assert.deepEqual(r.fields, ['CAMPO A', 'CAMPO B'])
    assert.equal(r.sourceRows, 2)
    assert.equal(r.sourceFile, '2026_10.csv')
  })

  it('filtra por operadora, bacia, campo secundário, intervalo e produção', async () => {
    const byOperator = await api.get('/api/v1/production?operator=OUTRA')
    assert.equal(byOperator.body.meta.total, 2)
    const byField = await api.get('/api/v1/production?field=campo%20b')
    assert.deepEqual(byField.body.data.map((r: any) => r.wellId), ['P-1'])
    const range = await api.get('/api/v1/production?from=2026-09&to=2026-09&basin=potiguar')
    assert.deepEqual(range.body.data.map((r: any) => [r.wellId, r.period]), [['P-2', '2026-09']])
    const stopped = await api.get('/api/v1/production?period=2026-10&producing=false')
    assert.deepEqual(stopped.body.data.map((r: any) => r.wellId), ['P-2'])
    const top = await api.get('/api/v1/production?period=2026-10&sort=petroleum&order=desc&pageSize=1')
    assert.equal(top.body.data[0].wellId, 'P-3')
  })

  it('rejeita parâmetros inválidos ou desconhecidos com 400', async () => {
    const { status, body } = await api.get('/api/v1/production?period=2026-13&foo=1&pageSize=1000')
    assert.equal(status, 400)
    assert.equal(body.error.code, 'VALIDATION_ERROR')
    const params = body.error.details.map((d: any) => d.param).sort()
    assert.deepEqual(params, ['foo', 'pageSize', 'period'])
    assert.match(body.error.details.find((d: any) => d.param === 'foo').message, /desconhecido/)
    const mixed = await api.get('/api/v1/production?period=2026-10&from=2026-01')
    assert.equal(mixed.status, 400)
    const reversed = await api.get('/api/v1/production?from=2026-10&to=2026-01')
    assert.equal(reversed.status, 400)
  })

  it('GET /api/v1/wells/:wellId devolve o histórico e 404 para poço inexistente', async () => {
    const { status, body } = await api.get('/api/v1/wells/p-2')
    assert.equal(status, 200)
    assert.equal(body.well.operator, 'Outra')
    assert.equal(body.firstPeriod, '2026-09')
    assert.equal(body.lastPeriod, '2026-10')
    assert.deepEqual(body.history.map((h: any) => [h.period, h.petroleum, h.uptime]), [['2026-09', 4, 0.5], ['2026-10', 0, 0]])
    const missing = await api.get('/api/v1/wells/NAO-EXISTE')
    assert.equal(missing.status, 404)
    assert.equal(missing.body.error.code, 'NOT_FOUND')
  })

  it('GET /api/v1/periods resume cada mês', async () => {
    const { body } = await api.get('/api/v1/periods')
    assert.deepEqual(body.data.map((p: any) => [p.period, p.wells, p.producingWells, p.petroleum, p.days]), [
      ['2026-09', 2, 2, 14, 30],
      ['2026-10', 3, 2, 29, 31],
    ])
  })

  it('GET /api/v1/operators ordena pela produção do mês', async () => {
    const latest = await api.get('/api/v1/operators')
    assert.equal(latest.body.period, '2026-10')
    assert.deepEqual(latest.body.data.map((o: any) => [o.operator, o.wells, o.petroleum]), [['Operadora X', 2, 29], ['Outra', 1, 0]])
    const potiguar = await api.get('/api/v1/operators?period=2026-09&basin=Potiguar')
    assert.deepEqual(potiguar.body.data.map((o: any) => o.operator), ['Outra'])
  })

  it('GET /api/v1/imports lista os arquivos e seus meses', async () => {
    const { body } = await api.get('/api/v1/imports')
    assert.deepEqual(body.data.map((f: any) => [f.fileName, f.periods, f.records]), [['2026_09.csv', ['2026-09'], 2], ['2026_10.csv', ['2026-10'], 3]])
  })

  it('serve a documentação e responde 404 em JSON para rota inexistente', async () => {
    const spec = await api.get('/openapi.json')
    assert.equal(spec.status, 200)
    assert.ok(spec.body.paths['/api/v1/production'])
    const docs = await api.get('/docs/')
    assert.equal(docs.status, 200)
    assert.match(docs.body, /swagger/i)
    const missing = await api.get('/nao-existe')
    assert.equal(missing.status, 404)
    assert.equal(missing.body.error.code, 'NOT_FOUND')
  })
})
