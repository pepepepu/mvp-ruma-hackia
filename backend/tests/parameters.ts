import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { DEFAULT_PARAMS, PARAM_DEFINITIONS } from '../src/modules/parameters/parameters.definitions.ts'
import { DEFAULT_ENGINE_PARAMS, toEngineParams } from '../src/modules/parameters/parameters.service.ts'
import { loadDataset } from '../src/modules/queue/queue.dataset.ts'
import { analyze } from '../src/modules/queue/queue.engine.ts'
import { DROP, twoMonthsDb } from './support/fixture.ts'
import { startApp } from './support/helpers.ts'

describe('parâmetros: padrões', () => {
  it('os padrões são os documentados nas regras de negócio (seção 10)', () => {
    assert.deepEqual(DEFAULT_ENGINE_PARAMS, {
      barrelPrice: 517,
      lossDays: 30,
      investigateThreshold: -0.1,
      observeThreshold: -0.035,
      uptimeInvestigate: 0.5,
      uptimeGap: 0.2,
      uptimeTarget: 0.95,
      downtimeCap: 3,
      waterMargin: 0.15,
      minPeers: 3,
      peerFactorMin: 0.7,
      peerFactorMax: 1.3,
      ownFactorMin: 0.85,
      ownFactorMax: 1,
      trendWindow: 6,
      curveMinMonths: 3,
      rateMinUptime: 0.25,
      similarBand: 2,
      trendAlertFactor: 0.97,
      youngMonths: 12,
      newMonths: 6,
      jumpThreshold: 0.3,
      confidenceWeight: 0.5,
      typeCurveInvestigate: -0.3,
    })
  })

  it('todo padrão está dentro dos próprios limites', () => {
    for (const d of PARAM_DEFINITIONS) {
      if (d.type === 'number') assert.ok(d.default >= d.min && d.default <= d.max, d.key)
      else assert.ok(d.default.length <= d.maxLength, d.key)
    }
  })

  it('preço e dias só escalam a perda: não mudam ordem nem alertas', () => {
    const ds = loadDataset(twoMonthsDb())
    const scope = { operator: 'Petrobras', field: '' }
    const base = analyze(ds, scope, DEFAULT_ENGINE_PARAMS)
    const doubled = analyze(ds, scope, toEngineParams({ ...DEFAULT_PARAMS, barrelPrice: 1034 }))
    assert.deepEqual(doubled.map((r) => [r.id, r.state]), base.map((r) => [r.id, r.state]))
    base.forEach((r, i) => assert.ok(Math.abs(doubled[i]!.loss - 2 * r.loss) <= 1))
  })
})

describe('API de parâmetros', () => {
  let api: Awaited<ReturnType<typeof startApp>>
  const SUMMARY = '/api/v1/queue/summary?operator=Petrobras'

  before(async () => {
    api = await startApp(twoMonthsDb())
  })
  after(() => api.close())

  it('GET devolve valores, padrões e definições, sem nada alterado', async () => {
    const { status, body } = await api.get('/api/v1/parameters')
    assert.equal(status, 200)
    assert.equal(body.values.investigateDrop, 10)
    assert.equal(body.values.barrelPrice, 517)
    assert.deepEqual(body.customized, [])
    assert.equal(body.updatedAt, null)
    const def = body.definitions.find((d: any) => d.key === 'investigateDrop')
    assert.equal(def.group, 'triage')
    assert.ok(body.definitions.some((d: any) => d.group === 'advanced' && d.section === 'display'))
  })

  it('recusa valores fora da faixa, chaves desconhecidas e combinações incoerentes', async () => {
    const range = await api.put('/api/v1/parameters', { values: { investigateDrop: 500, lossDays: 30.5 } })
    assert.equal(range.status, 400)
    assert.deepEqual(range.body.error.details.map((d: any) => d.param).sort(), ['investigateDrop', 'lossDays'])
    const unknown = await api.put('/api/v1/parameters', { values: { foo: 1 } })
    assert.equal(unknown.status, 400)
    const curve = await api.put('/api/v1/parameters', { values: { curveMinMonths: 8 } })
    assert.equal(curve.status, 400, 'meses mínimos da curva maiores que a janela')
    assert.equal(curve.body.error.details[0].param, 'curveMinMonths')
    const cross = await api.put('/api/v1/parameters', { values: { observeDrop: 12 } })
    assert.equal(cross.status, 400)
    assert.equal(cross.body.error.details[0].param, 'observeDrop')
    assert.match(cross.body.error.details[0].message, /menor que a queda para investigar/)
  })

  it('simular mostra o impacto sem salvar nada', async () => {
    const before = (await api.get(SUMMARY)).body.totals.byStatus.Investigar
    const { status, body } = await api.request('POST', '/api/v1/parameters/simulate', {
      json: { operator: 'Petrobras', values: { investigateDrop: 40, observeDrop: 30 } },
    })
    assert.equal(status, 200)
    assert.equal(body.current.byAlert.Investigar, before)
    assert.ok(body.preview.byAlert.Investigar < before, 'com limite de 40%, menos poços vão para Investigar')
    assert.equal(body.preview.wells, body.current.wells)
    assert.equal((await api.get(SUMMARY)).body.totals.byStatus.Investigar, before, 'nada foi gravado')
  })

  it('salvar recalcula a fila na hora; restaurar volta ao padrão', async () => {
    const original = (await api.get(SUMMARY)).body
    const dropBefore = (await api.get(`/api/v1/queue/wells/${DROP}?operator=Petrobras`)).body
    assert.equal(dropBefore.alert, 'Investigar')

    const saved = await api.put('/api/v1/parameters', { values: { investigateDrop: 40, observeDrop: 25, barrelPrice: 600, barrelPriceNote: 'Brent de teste' } })
    assert.equal(saved.status, 200)
    assert.deepEqual([...saved.body.customized].sort(), ['barrelPrice', 'barrelPriceNote', 'investigateDrop', 'observeDrop'])
    assert.ok(saved.body.updatedAt)

    const after = (await api.get(SUMMARY)).body
    assert.ok(after.totals.byStatus.Investigar < original.totals.byStatus.Investigar)
    const drop = (await api.get(`/api/v1/queue/wells/${DROP}?operator=Petrobras`)).body
    assert.equal(drop.alert, 'Observar', 'a vazão por dia produzido caiu 29%: entre os novos limites de 25% e 40%')

    // Salvar um valor igual ao padrão o tira da lista de alterados.
    const back = await api.put('/api/v1/parameters', { values: { barrelPrice: 517 } })
    assert.ok(!back.body.customized.includes('barrelPrice'))

    const reset = await api.del('/api/v1/parameters')
    assert.equal(reset.status, 200)
    assert.deepEqual(reset.body.customized, [])
    assert.equal(reset.body.values.investigateDrop, 10)
    assert.deepEqual((await api.get(SUMMARY)).body.totals, original.totals)
  })
})
