import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { LlmError, type LlmProvider } from '../src/llm/llm.types.ts'
import { parseLocations } from '../src/modules/locations/locations.parser.ts'
import type { RegistryEntry } from '../src/modules/locations/locations.repository.ts'
import { areaTemplate, createDossierWriter, wellFacts, type DossierEvent } from '../src/modules/idle/idle.dossier.ts'
import {
  confidenceOf,
  createNeighborFinder,
  exclusionOf,
  isRegistryCandidate,
  peerStats,
  returnEvents,
  siteOfWell,
  stopAt,
  stopSignals,
  type IdleParams,
} from '../src/modules/idle/idle.engine.ts'
import { fitMedianRidge, medianAbs, predict } from '../src/modules/idle/idle.model.ts'
import { buildEstimator } from '../src/modules/idle/idle.service.ts'
import type { AnpWell, Dataset } from '../src/modules/queue/queue.engine.ts'
import { importAnpFile } from '../src/seed/importer.ts'
import { silentLogger } from '../src/shared/logger.ts'
import { anpCsv, memoryDb, startApp, type Line } from './support/helpers.ts'

// ── Apoio ────────────────────────────────────────────────────────────────────

const PERIODS = ['2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10']
const P: IdleParams = { idleMonths: 2, radiusKm: 3, depthBand: 0.3, registryDiscount: 0.5, rateMinUptime: 0.25, minPeers: 3, barrelPrice: 500 }
const FULL = (p: string) => (new Date(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0).getDate() * 24)

/** Poço sintético: `oil[i]` é o petróleo (bbl/dia) do mês i; `hours[i]` o tempo, padrão o mês inteiro. */
function well(id: string, oil: number[], extra: Partial<AnpWell> = {}, hours?: number[], water?: number[]): AnpWell {
  const months: AnpWell['months'] = {}
  PERIODS.forEach((p, i) => {
    if (oil[i] === undefined) return
    months[p] = { petroleum: oil[i]!, water: water?.[i] ?? 0, gasTotal: 0, hours: oil[i]! > 0 ? (hours?.[i] ?? FULL(p)) : 0 }
  })
  return { id, operatorName: id, state: 'Bahia', basin: 'Recôncavo', field: 'CAMPO A', fields: ['CAMPO A'], operator: 'Operadora X', contract: '', installation: '', installationType: '', stream: '', api: null, months, ...extra }
}

function reg(name: string, extra: Partial<RegistryEntry> = {}): RegistryEntry {
  return { key: name, name, latitude: null, longitude: null, situation: 'FECHADO', category: 'Desenvolvimento', reclassification: 'PRODUTOR COMERCIAL DE PETRÓLEO', formation: '', depth: null, field: 'CAMPO A', basin: 'Recôncavo', operator: 'Operadora X', state: 'BA', onshore: true, ...extra }
}

const steady = (v: number) => PERIODS.map(() => v)
const stoppedAt = (v: number, lastIndex: number) => PERIODS.map((_, i) => (i <= lastIndex ? v : 0))

// ── Parada ───────────────────────────────────────────────────────────────────

describe('poço parado (RN-80)', () => {
  it('conta os meses desde a última produção e exige o mínimo', () => {
    const w = well('S', stoppedAt(20, 8)) // produziu até jul/2026
    const s = stopAt(w, PERIODS, 11, P)!
    assert.equal(s.lastPeriod, '2026-07')
    assert.equal(s.monthsIdle, 3)
    assert.equal(s.preRate, 20)
    assert.equal(s.preRateSource, 'valid')
    assert.equal(stopAt(well('T', stoppedAt(20, 10)), PERIODS, 11, P), null, '1 mês parado não conta com idleMonths = 2')
    assert.equal(stopAt(well('U', steady(20)), PERIODS, 11, P), null, 'produzindo no mês não é parado')
    assert.equal(stopAt(well('V', steady(0)), PERIODS, 11, P), null, 'nunca produziu')
  })

  it('não normaliza um teste de poucas horas: usa a média do mês corrido', () => {
    const oil = PERIODS.map((_, i) => (i === 6 ? 1.1 : 0))
    const hours = PERIODS.map((_, i) => (i === 6 ? 4 : 0))
    const s = stopAt(well('W', oil, {}, hours), PERIODS, 11, P)!
    assert.equal(s.preRateSource, 'partial')
    assert.equal(s.preRate, 1.1)
  })

  it('mede água subindo e vazão caindo antes de parar, e vira hipótese', () => {
    const oil = [40, 40, 40, 40, 40, 40, 30, 20, 15, 0, 0, 0]
    const water = [10, 10, 10, 10, 10, 10, 20, 40, 60, 0, 0, 0]
    const s = stopAt(well('X', oil, {}, undefined, water), PERIODS, 11, P)!
    assert.ok(s.bswRise > 0.05)
    assert.ok(s.preTrend < -0.15)
    const kinds = stopSignals(s, 1).map((x) => x.kind)
    assert.ok(kinds.includes('water'))
    assert.ok(kinds.includes('decline'))
    assert.ok(stopSignals(s, 1).every((x) => x.text.includes('Hipótese')))
    assert.ok(stopSignals(s, 4).some((x) => x.kind === 'collective'))
  })
})

// ── Cadastro ─────────────────────────────────────────────────────────────────

describe('cadastro da ANP (RN-81, RN-87)', () => {
  it('exclui arrasado, abandonado de vez, injetor e poço seco', () => {
    assert.match(exclusionOf(reg('A', { situation: 'ARRASADO' }))!, /ARRASADO/)
    assert.ok(exclusionOf(reg('B', { situation: 'ABANDONADO PERMANENTEMENTE' })))
    assert.ok(exclusionOf(reg('C', { situation: 'CEDIDO PARA A CAPTAÇÃO DE ÁGUA' })))
    assert.ok(exclusionOf(reg('D', { category: 'Injeção' })))
    assert.ok(exclusionOf(reg('E', { reclassification: 'SECO SEM INDÍCIOS' })))
    assert.equal(exclusionOf(reg('F')), null)
    assert.equal(exclusionOf(undefined), null, 'sem cadastro não exclui')
  })

  it('camada só cadastro: fechado, em terra, produtor de petróleo, com campo', () => {
    assert.equal(isRegistryCandidate(reg('A')), true)
    assert.equal(isRegistryCandidate(reg('B', { situation: 'ABANDONADO TEMPORARIAMENTE COM MONITORAMENTO' })), true)
    assert.equal(isRegistryCandidate(reg('C', { reclassification: 'PRODUTOR COMERCIAL DE GÁS NATURAL' })), false)
    assert.equal(isRegistryCandidate(reg('D', { onshore: false })), false)
    assert.equal(isRegistryCandidate(reg('E', { field: '' })), false)
    assert.equal(isRegistryCandidate(reg('F', { situation: 'PRODUZINDO' })), false)
  })

  it('lê as colunas extras da Tabela de Poços e aceita arquivo só com coordenadas', () => {
    const csv = [
      'POCO;SITUACAO;CATEGORIA;RECLASSIFICACAO;GEOLOGIA_FORMACAO_FINAL;PROFUNDIDADE_SONDADOR_M;CAMPO;BACIA;OPERADOR;ESTADO;TERRA_MAR;LATITUDE_BASE_DD;LONGITUDE_BASE_DD',
      '7-AA-1-BA;Fechado;Desenvolvimento;PRODUTOR COMERCIAL DE PETRÓLEO;Sergi;1200;CAMPO A;Recôncavo;Operadora X;BA;T;-12,5;-38,4',
      '7-AA-2-BA;FECHADO;Desenvolvimento;PRODUTOR COMERCIAL DE PETRÓLEO;;0;CAMPO A;Recôncavo;Operadora X;BA;T;;',
    ].join('\n')
    const r = parseLocations(csv)
    assert.equal(r.locations.length, 1)
    assert.equal(r.registry.length, 2, 'poço sem coordenada continua no cadastro')
    assert.equal(r.registry[0]!.situation, 'FECHADO')
    assert.equal(r.registry[0]!.formation, 'Sergi')
    assert.equal(r.registry[0]!.depth, 1200)
    assert.equal(r.registry[1]!.depth, null, 'profundidade zero é sem dado')
    assert.equal(r.registry[0]!.onshore, true)
    const plain = parseLocations('POCO;LATITUDE_BASE_DD;LONGITUDE_BASE_DD\n1-AA-1-RN;-4,9;-37,2')
    assert.equal(plain.registry[0]!.situation, '')
  })
})

// ── Vizinhos ─────────────────────────────────────────────────────────────────

describe('vizinhos (RN-82)', () => {
  const target = well('S', stoppedAt(20, 8))
  const near = well('N1', steady(18), { field: 'OUTRO', fields: ['OUTRO'] })
  const far = well('N2', steady(18), { field: 'OUTRO', fields: ['OUTRO'] })
  const sameField = well('N3', steady(22))
  const deep = well('N4', steady(30))
  const sameFormation = well('N5', steady(25), { field: 'OUTRO', fields: ['OUTRO'] })
  const stopped = well('N6', stoppedAt(25, 5))
  const dataset: Dataset = { wells: [target, near, far, sameField, deep, sameFormation, stopped], periods: PERIODS }
  const registry = new Map<string, RegistryEntry>([
    ['S', reg('S', { latitude: -12.5, longitude: -38.4, depth: 1000, formation: 'Sergi' })],
    ['N1', reg('N1', { latitude: -12.51, longitude: -38.4, depth: 1100 })], // ~1,1 km
    ['N2', reg('N2', { latitude: -12.6, longitude: -38.4, depth: 1000 })], // ~11 km
    ['N3', reg('N3', { depth: 900 })], // mesmo campo, sem coordenada
    ['N4', reg('N4', { latitude: -12.5, longitude: -38.41, depth: 3000 })], // perto, mas fundo demais
    ['N5', reg('N5', { latitude: -12.52, longitude: -38.4, depth: 1000, formation: 'SERGI' })], // ~2,2 km, mesma formação
    ['N6', reg('N6', { latitude: -12.5, longitude: -38.4 })],
  ])
  const sites = new Map(dataset.wells.map((w) => [w.id, siteOfWell(w, registry.get(w.id))]))
  const finder = createNeighborFinder(dataset, sites, P)

  it('mesmo campo ou dentro do raio, profundidade parecida, produzindo no mês; mesma formação primeiro', () => {
    const found = finder.find(sites.get('S')!, 11)
    assert.deepEqual(found.map((n) => n.well.id), ['N5', 'N1', 'N3'])
    assert.equal(found[0]!.sameFormation, true)
    assert.equal(found[2]!.distanceKm, null, 'vizinho pelo campo, sem coordenada')
    const stats = peerStats(found, PERIODS, 8, P)
    assert.equal(stats.count, 3)
    assert.equal(stats.sameFormation, 1)
    assert.equal(stats.medianRate, 22)
    assert.equal(stats.shift, 0, 'vizinhos com vazão estável')
  })

  it('confiança: vizinhos, formação, cadastro e vazão de antes', () => {
    const three = { count: 3, sameFormation: 0, sameFormationRated: 0, rates: [1, 2, 3], medianRate: 2, shift: 0 }
    assert.equal(confidenceOf(three, true, 'valid', P).level, 'alta')
    assert.equal(confidenceOf({ ...three, rates: [1] }, true, 'valid', P).level, 'média')
    assert.equal(confidenceOf({ ...three, rates: [1], sameFormation: 1, sameFormationRated: 1 }, true, 'valid', P).level, 'alta', 'formação sobe um nível')
    assert.equal(confidenceOf(three, false, 'valid', P).level, 'média', 'sem cadastro desce um nível')
    assert.equal(confidenceOf({ ...three, rates: [] }, false, 'partial', P).level, 'baixa')
  })
})

// ── Modelo ───────────────────────────────────────────────────────────────────

describe('modelo de reativação (RN-84)', () => {
  it('regressão pela mediana aprende a relação e não se deixa puxar por casos extremos', () => {
    const xs: number[][] = []
    const ys: number[] = []
    for (let i = 0; i < 200; i++) {
      const a = (i % 20) / 10
      xs.push([a, ((i * 7) % 11) / 11])
      ys.push(i % 10 === 0 ? 8 : 0.5 * a - 0.2) // 10% de casos absurdos
    }
    const m = fitMedianRidge(xs, ys, 0.001)
    assert.ok(Math.abs(predict(m, [1, 0.5]) - 0.3) < 0.05)
    assert.ok(medianAbs(xs.map((x, i) => ys[i]! - predict(m, x)))! < 0.05)
  })

  it('usa a referência quando o modelo não erra menos que ela no teste', () => {
    // Sinais sem relação nenhuma com o alvo: o modelo não tem como ganhar da mediana.
    const samples = Array.from({ length: 120 }, (_, i) => ({
      x: [((i * 37) % 17) / 17, ((i * 13) % 7) / 7],
      e: { y: [-0.3, -0.1, 0, 0.1, 0.4][i % 5]!, returnPeriod: PERIODS[3 + (i % 9)]! } as never,
    }))
    const est = buildEstimator(samples, PERIODS)
    assert.equal(est.evaluation.ready, true)
    assert.equal(est.evaluation.usesModel, false)
    assert.equal(est.method, 'baseline')
    assert.equal(est.evaluation.baselineFactor, 1)
    assert.ok(est.bandLow < 1 && est.bandHigh > 1)
    assert.ok(est.evaluation.coverage! > 0.3)
  })

  it('casos de volta: só entram com vazão de antes medida', () => {
    const back = well('R', [20, 20, 20, 20, 0, 0, 18, 18, 18, 18, 18, 18])
    const test = well('T', [1, 0, 0, 0, 0, 0, 18, 18, 18, 18, 18, 18], {}, [3, 0, 0, 0, 0, 0, 720, 720, 720, 720, 720, 720])
    const events = returnEvents({ wells: [back, test], periods: PERIODS }, P)
    assert.equal(events.length, 1)
    assert.equal(events[0]!.returnPeriod, '2026-05')
    assert.ok(Math.abs(events[0]!.y - Math.log(18 / 20)) < 1e-9)
  })
})

// ── API ──────────────────────────────────────────────────────────────────────

function idleDb() {
  const db = memoryDb()
  for (const period of PERIODS) {
    const [y, m] = period.split('-')
    const i = PERIODS.indexOf(period)
    const lines: Line[] = []
    const add = (well: string, oil: number, field = 'CAMPO A') => oil > 0 && lines.push({ well, period: `${y}/${m}`, oil: String(oil).replace('.', ','), field })
    add('7-PAR-1-BA', i <= 8 ? 30 : 0) // parou depois de jul/2026
    add('7-ARR-1-BA', i <= 8 ? 50 : 0) // parou, mas está arrasado no cadastro
    for (const n of ['7-VIZ-1-BA', '7-VIZ-2-BA', '7-VIZ-3-BA']) add(n, 25 + n.length)
    importAnpFile(db, `${period}.csv`, anpCsv(lines))
  }
  return db
}

const REGISTRY = [
  'POCO;SITUACAO;CATEGORIA;RECLASSIFICACAO;GEOLOGIA_FORMACAO_FINAL;PROFUNDIDADE_SONDADOR_M;CAMPO;BACIA;OPERADOR;ESTADO;TERRA_MAR;LATITUDE_BASE_DD;LONGITUDE_BASE_DD',
  '7-PAR-1-BA;FECHADO;Desenvolvimento;PRODUTOR COMERCIAL DE PETRÓLEO;;1000;CAMPO A;Recôncavo;Operadora X;BA;T;-12,5;-38,4',
  '7-ARR-1-BA;ARRASADO;Desenvolvimento;PRODUTOR COMERCIAL DE PETRÓLEO;;1000;CAMPO A;Recôncavo;Operadora X;BA;T;-12,5;-38,41',
  '7-FEC-9-BA;FECHADO;Desenvolvimento;PRODUTOR COMERCIAL DE PETRÓLEO;;1000;CAMPO A;Recôncavo;Operadora X;BA;T;-12,51;-38,4',
  '7-VIZ-1-BA;PRODUZINDO;Desenvolvimento;PRODUTOR COMERCIAL DE PETRÓLEO;;1000;CAMPO A;Recôncavo;Operadora X;BA;T;-12,5;-38,42',
].join('\n')

async function collectSse(text: string): Promise<DossierEvent[]> {
  return text
    .split('\n\n')
    .filter(Boolean)
    .map((block) => ({ type: /^event: (.+)$/m.exec(block)![1], ...JSON.parse(/^data: (.+)$/m.exec(block)![1]!) }) as DossierEvent)
}

function fakeLlm(text: string): LlmProvider {
  return {
    name: 'fake',
    model: 'fake-1',
    async *stream() {
      for (let i = 0; i < text.length; i += 10) yield text.slice(i, i + 10)
    },
  }
}

describe('API de poços parados', () => {
  it('lista, detalha, decide e escreve o dossiê sem IA', async () => {
    const db = idleDb()
    const app = await startApp(db)
    try {
      assert.equal((await app.get('/api/v1/idle')).status, 400, 'exige operadora, campo ou bacia')
      assert.equal((await app.upload('/api/v1/locations?fileName=pocos.csv', Buffer.from(REGISTRY, 'utf8'))).status, 201)

      const list = await app.get('/api/v1/idle?operator=Operadora%20X')
      assert.equal(list.status, 200)
      assert.deepEqual(list.body.data.map((i: { wellId: string }) => i.wellId), ['7-PAR-1-BA'], 'o arrasado fica de fora')
      const item = list.body.data[0]
      assert.equal(item.monthsIdle, 3)
      assert.ok(item.preRate >= 30 && item.preRate < 32, 'vazão por dia produzido: 720 h num mês de 31 dias')
      assert.equal(item.peers, 3)
      assert.equal(item.confidence, 'alta')
      assert.ok(item.low <= item.probable && item.probable <= item.high)
      assert.ok(Math.abs(item.revenueYear - item.probable * 365 * list.body.meta.evaluation.uptime * 517) <= item.revenueYear * 0.001, "receita = vazão × 365 × tempo operando × preço")
      assert.equal(list.body.meta.evaluation.ready, false, 'sem casos de volta suficientes')

      const registry = await app.get('/api/v1/idle?field=CAMPO%20A&layer=registry')
      assert.deepEqual(registry.body.data.map((i: { wellId: string }) => i.wellId), ['7-FEC-9-BA'])
      assert.equal(registry.body.data[0].confidence, 'baixa')

      const detail = await app.get('/api/v1/idle/wells/7-PAR-1-BA')
      assert.equal(detail.status, 200)
      assert.equal(detail.body.method, 'baseline')
      assert.equal(detail.body.neighbors.length, 3)
      assert.equal(detail.body.series.length, 12)
      assert.equal((await app.get('/api/v1/idle/wells/7-VIZ-1-BA')).status, 404)

      assert.deepEqual((await app.get('/api/v1/idle/ids?operator=Operadora%20X')).body.data, ['7-PAR-1-BA'])
      const areas = await app.get('/api/v1/idle/areas')
      assert.equal(areas.body.fields[0].field, 'CAMPO A')

      // Decisões (RN-88): descarte exige motivo; avaliar → proposta; reabrir.
      assert.equal((await app.put('/api/v1/idle/decisions/7-PAR-1-BA', { status: 'Descartado' })).status, 400)
      assert.equal((await app.put('/api/v1/idle/decisions/7-PAR-1-BA', { status: 'Avaliar reativação' })).status, 200)
      assert.equal((await app.put('/api/v1/idle/decisions/7-PAR-1-BA', { status: 'Descartado', note: 'x' })).status, 409)
      assert.equal((await app.put('/api/v1/idle/decisions/7-PAR-1-BA', { status: 'Reativação proposta' })).status, 200)
      assert.equal((await app.put('/api/v1/idle/decisions/7-FEC-9-BA', { status: 'Descartado', note: 'sem acesso' })).status, 200, 'poço só do cadastro')
      assert.equal((await app.get('/api/v1/idle?field=CAMPO%20A&layer=registry')).body.data.length, 0, 'descartado sai da lista')
      assert.equal((await app.get('/api/v1/idle?field=CAMPO%20A&layer=registry&status=discarded')).body.data.length, 1)
      assert.equal((await app.del('/api/v1/idle/decisions/7-FEC-9-BA')).status, 204)
      // A decisão da fila do mesmo poço é independente (kind diferente).
      assert.equal((await app.put('/api/v1/decisions/7-PAR-1-BA', { status: 'Visita marcada' })).status, 200)
      assert.equal((await app.get('/api/v1/idle/wells/7-PAR-1-BA')).body.decision.status, 'Reativação proposta')
      assert.equal((await app.get('/api/v1/decisions')).body.data.length, 1)

      const dossier = await app.post('/api/v1/idle/dossier', { wellId: '7-PAR-1-BA', audience: 'operator' })
      const events = await collectSse(dossier.body)
      assert.deepEqual(events[0], { type: 'start', source: 'modelo', cached: false })
      const text = events.filter((e) => e.type === 'delta').map((e) => (e as { text: string }).text).join('')
      assert.match(text, /7-PAR-1-BA/)
      assert.match(text, /Antes da intervenção/)
      assert.equal(events.at(-1)!.type, 'done')

      const area = await collectSse((await app.post('/api/v1/idle/dossier', { field: 'CAMPO A', audience: 'buyer' })).body)
      assert.match((area[1] as { text: string }).text, /Potencial escondido em campo CAMPO A/)
      assert.equal((await app.post('/api/v1/idle/dossier', { wellId: '7-PAR-1-BA', field: 'CAMPO A' })).status, 400, 'poço ou escopo, não os dois')
    } finally {
      await app.close()
    }
  })

  it('dossiê com IA: streaming, cache e texto padrão quando o provedor falha', async () => {
    const db = idleDb()
    const llm = fakeLlm('**Dossiê** do poço 7-PAR-1-BA: provável reativação.')
    const app = await startApp(db, { llm })
    try {
      const first = await collectSse((await app.post('/api/v1/idle/dossier', { wellId: '7-PAR-1-BA' })).body)
      assert.deepEqual(first[0], { type: 'start', source: 'ia', cached: false })
      const text = first.filter((e) => e.type === 'delta').map((e) => (e as { text: string }).text).join('')
      assert.equal(text, 'Dossiê do poço 7-PAR-1-BA: provável reativação.', 'sem markdown')
      const second = await collectSse((await app.post('/api/v1/idle/dossier', { wellId: '7-PAR-1-BA' })).body)
      assert.deepEqual(second[0], { type: 'start', source: 'ia', cached: true })
    } finally {
      await app.close()
    }

    const failing: LlmProvider = {
      name: 'fail',
      model: 'fail-1',
      async *stream() {
        yield 'começo '
        throw new LlmError('unavailable', 'fora do ar')
      },
    }
    const writer = createDossierWriter({ llm: failing, timeoutMs: 5000, logger: silentLogger })
    const events: DossierEvent[] = []
    for await (const ev of writer.write('well', 'operator', 'fatos', 'texto padrão', new AbortController().signal)) events.push(ev)
    assert.deepEqual(events.map((e) => e.type), ['start', 'delta', 'replace', 'done'])
    assert.equal((events[2] as { text: string }).text, 'texto padrão')
  })

  it('fatos do dossiê: só números calculados, motivos como hipótese', () => {
    const d = {
      wellId: 'P-1', layer: 'history', operator: 'Op', field: 'F', basin: 'B', state: 'BA', situation: 'FECHADO', registered: true,
      lastPeriod: '2026-07', monthsIdle: 3, preRate: 30, preBsw: 0.5, low: 18, probable: 29.6, high: 72, revenueLow: 1, revenueYear: 2, revenueHigh: 3,
      confidence: 'alta', confidenceReasons: ['3 vizinhos'], peers: 3, sameFormationPeers: 0, peerMedianRate: 28, score: 2, inQueue: true, decision: null, rank: 1,
      latitude: null, longitude: null, depth: 1000, formation: '', category: '', reclassification: '', factor: 0.987, method: 'baseline',
      signals: [{ kind: 'water', text: 'Água subindo. Hipótese: x.' }], drivers: [], neighbors: [], series: [],
    } as const
    const facts = wellFacts(d as never, null, 517)
    assert.match(facts, /provável 29,6 bbl\/dia · pessimista 18,0 · otimista 72,0/)
    assert.match(facts, /hipóteses, não diagnóstico/)
    const area = areaTemplate({ label: 'campo F', period: '2026-10', evaluation: null, totals: { history: { wells: 1, probable: 29.6, revenueYear: 2 }, registry: { wells: 0, probable: 0, revenueYear: 0 } }, current: { wells: 2, petroleum: 40 }, top: [d as never], byConfidence: { alta: 1 } }, 517, 'operator')
    assert.match(area, /campo F: 1 poços parados/)
  })
})
