import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseCoordinate, parseLocations, wellKey } from '../src/modules/locations/locations.parser.ts'
import { auc, precisionAt, score, train } from '../src/modules/radar/radar.model.ts'
import { memoryDb, startApp } from './support/helpers.ts'

describe('tabela de poços da ANP', () => {
  it('casa o nome do poço da produção com o da tabela', () => {
    assert.equal(wellKey('1-ABV-1D-RN'), wellKey('1ABV 0001D RN'))
    assert.equal(wellKey('7-ROU-38D-BA'), wellKey('7-ROU-038D-BA'))
    assert.notEqual(wellKey('7-ROU-38D-BA'), wellKey('7-ROU-39D-BA'))
  })

  it('lê coordenadas decimais e em graus, minutos e segundos', () => {
    assert.equal(parseCoordinate('-4,9180855555'), -4.9180855555)
    assert.ok(Math.abs(parseCoordinate('\t-04:55:05,108')! + 4.91808) < 1e-4)
    assert.equal(parseCoordinate(''), null)
  })

  it('usa as colunas em graus decimais e ignora linhas sem coordenada', () => {
    const csv = [
      'POCO;CADASTRO;LATITUDE_BASE_4C;LONGITUDE_BASE_4C;LATITUDE_BASE_DD;LONGITUDE_BASE_DD',
      '1-AA-1-RN;1;"\t-04:55:05,108";"\t-37:13:28,721";-4,9180855555;-37,2246447222',
      '1-BB-2-BA;2;;;;',
    ].join('\r\n')
    const r = parseLocations(csv)
    assert.equal(r.locations.length, 1)
    assert.equal(r.skipped, 1)
    assert.deepEqual(r.locations[0], { key: wellKey('1-AA-1-RN'), name: '1-AA-1-RN', latitude: -4.9180855555, longitude: -37.2246447222 })
  })

  it('recusa um arquivo sem latitude e longitude', () => {
    assert.throws(() => parseLocations('Estado;Bacia;Nome Poço ANP\nBA;Recôncavo;P-1'), /latitude/)
  })
})

describe('modelo do radar', () => {
  it('aprende um padrão simples e mede o acerto', () => {
    const samples = Array.from({ length: 400 }, (_, i) => {
      const a = (i % 20) / 20
      const b = ((i * 7) % 13) / 13
      return { x: [a, b], y: (a > 0.6 ? 1 : 0) as 0 | 1 }
    })
    const model = train(samples)
    const scores = samples.map((s) => score(model, s.x))
    assert.ok(auc(scores, samples.map((s) => s.y))! > 0.95)
    assert.ok(precisionAt(scores, samples.map((s) => s.y), 50).precision > 0.9)
  })

  it('AUC é nula sem as duas classes', () => {
    assert.equal(auc([0.1, 0.2], [0, 0]), null)
  })
})

describe('API do radar e do mapa', () => {
  it('responde mesmo com pouco histórico e importa coordenadas', async () => {
    const db = memoryDb()
    const app = await startApp(db)
    try {
      const radar = await app.get('/api/v1/radar?operator=Operadora%20X')
      assert.equal(radar.status, 200)
      assert.equal(radar.body.meta.ready, false)
      const bad = await app.upload('/api/v1/locations', Buffer.from('a;b\n1;2'))
      assert.equal(bad.status, 422)
      const ok = await app.upload('/api/v1/locations?fileName=pocos.csv', Buffer.from('POCO;LATITUDE_BASE_DD;LONGITUDE_BASE_DD\n1-AA-1-RN;-4,9;-37,2'))
      assert.equal(ok.status, 201)
      assert.equal(ok.body.locations, 1)
      const map = await app.get('/api/v1/map?operator=Operadora%20X')
      assert.equal(map.status, 200)
      assert.equal(map.body.meta.hasLocations, true)
    } finally {
      await app.close()
    }
  })
})
