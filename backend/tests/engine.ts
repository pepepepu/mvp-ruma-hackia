import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { DEFAULT_ENGINE_PARAMS as P } from '../src/modules/parameters/parameters.service.ts'
import { DEFAULT_PARAMS } from '../src/modules/parameters/parameters.definitions.ts'
import { createParametersService } from '../src/modules/parameters/parameters.service.ts'
import { daysInPeriod } from '../src/modules/production/production.metrics.ts'
import { analyze, fitDeclineCurve, monthNumber, previousPeriodOf, rateOf, similarPeers, type AnpWell, type Dataset } from '../src/modules/queue/queue.engine.ts'

/** Seis meses seguidos. As horas seguem os dias reais de cada mês, então fração operada e vazão ficam exatas. */
const PERIODS = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']
/** Os mesmos seis meses de produção, mas com um buraco antes do último (jun e jul não foram importados). */
const GAP = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-08']

/** Poço sintético: vazões por dia produzido e frações do mês operadas, mês a mês. */
function well(id: string, operator: string, rates: number[], uptimes: number[] = rates.map(() => 1), basin = 'Recôncavo', periods = PERIODS): AnpWell {
  const months: AnpWell['months'] = {}
  rates.forEach((r, i) => {
    const u = uptimes[i]!
    months[periods[i]!] = { petroleum: r * u, water: r * u, gasTotal: 0, hours: u * daysInPeriod(periods[i]!) * 24 }
  })
  return { id, operatorName: id, state: 'BA', basin, field: 'F', fields: ['F'], operator, contract: '', installation: '', installationType: '', stream: '', api: null, months }
}

/** Vizinhos estáveis de outra operadora, com vazões dadas. */
const peers = (rates: number[]) => rates.map((r, i) => well(`P-${i}`, 'Outra', PERIODS.map(() => r)))

const run = (wells: AnpWell[], target = 'A') => {
  const ds: Dataset = { wells, periods: PERIODS }
  return analyze(ds, { operator: 'Op', field: '' }, P).find((r) => r.id === target)!
}

describe('produção normalizada pelo tempo produzido', () => {
  it('vazão = petróleo ÷ fração do mês operada', () => {
    assert.deepEqual(rateOf({ petroleum: 50, water: 0, gasTotal: 0, hours: 360 }, '2026-06'), { rate: 100, uptime: 0.5 })
    assert.equal(rateOf({ petroleum: 0, water: 0, gasTotal: 0, hours: 720 }, '2026-06'), null)
  })

  it('poço que parou metade do mês na vazão de sempre: sem desvio, perda só pelas horas paradas', () => {
    const r = run([well('A', 'Op', [100, 100, 100, 100, 100, 100], [1, 1, 1, 1, 1, 0.5]), ...peers([80, 90, 100, 110, 120])])
    assert.ok(Math.abs(r.dev!) < 1e-9, 'a vazão por dia produzido não caiu')
    assert.ok(r.rateLossBbl < 1e-9)
    assert.ok(Math.abs(r.downtimeLossBbl - 100 * (1 - 0.5)) < 1e-6, 'esperada × (meta 100% − 50% operado)')
    assert.ok(r.reasons.some((x) => x.kind === 'downtime'))
    assert.ok(!r.reasons.some((x) => x.kind === 'drop'))
  })
})

describe('curva de declínio explícita', () => {
  it('ajusta a exponencial nos meses válidos e projeta o mês da fila', () => {
    const rates = [100, 95, 90.25, 85.7375, 81.450625]
    const curve = fitDeclineCurve(rates.map((rate, index) => ({ index, t: monthNumber(PERIODS[index]!), rate })), PERIODS, 5, P)!
    assert.ok(Math.abs(curve.factor - 0.95) < 1e-9)
    assert.ok(Math.abs(curve.decline - 0.05) < 1e-9)
    assert.ok(Math.abs(curve.qi - 100) < 1e-6)
    assert.equal(curve.months, 5)
    assert.deepEqual([curve.from, curve.to], ['2026-01', '2026-05'])
    assert.equal(curve.points.length, 6, 'do primeiro mês do ajuste até o mês da fila')
    assert.ok(Math.abs(curve.points.at(-1)!.rate - 100 * 0.95 ** 5) < 1e-6)
  })

  it('poço seguindo o próprio declínio pode esperar; abaixo da curva vai para investigar', () => {
    const decline = [100, 95, 90.25, 85.7375, 81.450625]
    const onCurve = run([well('A', 'Op', [...decline, 100 * 0.95 ** 5]), ...peers([80, 90, 100])])
    assert.equal(onCurve.expectedSource, 'curve')
    assert.ok(Math.abs(onCurve.dev!) < 1e-9)
    assert.equal(onCurve.state, 'Pode esperar')
    assert.ok(onCurve.reasons.some((x) => x.kind === 'trend'), 'declínio de 5% ao mês acima do limite de 3%')

    const below = run([well('A', 'Op', [...decline, 50]), ...peers([80, 90, 100])])
    assert.ok(Math.abs(below.expectedRate! - 100 * 0.95 ** 5) < 1e-6)
    assert.ok(below.dev! < -0.35)
    assert.equal(below.state, 'Investigar')
    assert.ok(Math.abs(below.lossBbl - (100 * 0.95 ** 5 - 50)) < 1e-6)
    assert.ok(Math.abs(below.expected! - (below.petroleum + below.lossBbl)) < 1e-9, 'esperado = real + perda')
  })

  it('meses com pouca operação ficam fora da curva', () => {
    const r = run([well('A', 'Op', [100, 5, 100, 100, 100, 100], [1, 0.1, 1, 1, 1, 1]), ...peers([80, 90, 100])])
    assert.equal(r.curve!.months, 4)
    assert.ok(Math.abs(r.curve!.factor - 1) < 1e-9)
  })

  it('com o padrão (fator máximo 1), um poço que subiu aos poucos não projeta alta', () => {
    const r = run([well('A', 'Op', [80, 88, 97, 107, 118, 130]), ...peers([80, 90, 100])])
    assert.equal(r.curve!.factor, 1)
    assert.ok(r.curve!.clamped)
    assert.ok(r.dev! > 0, 'a vazão atual está acima da curva limitada')
    assert.equal(r.state, 'Pode esperar')
  })

  it('poço maduro sem meses suficientes usa o último mês válido × variação dos parecidos', () => {
    const r = run([well('A', 'Op', [100, 0, 0, 0, 100, 100]), ...peers([80, 90, 100])])
    assert.equal(r.curve, null)
    assert.equal(r.age, null, 'já produzia no primeiro mês do banco: idade desconhecida, conta como maduro')
    assert.equal(r.expectedSource, 'previous')
    assert.equal(r.peers.factor, 1)
    assert.equal(r.expectedRate, 100)
    assert.equal(r.confianca, 'normal')
  })
})

describe('definição de poço parecido', () => {
  it('outra operadora, mesma bacia, vazão base entre a metade e o dobro', () => {
    const wells = [
      well('A', 'Op', PERIODS.map(() => 100)),
      well('B', 'Op', PERIODS.map(() => 100)),
      ...peers([40, 60, 100, 190, 250]),
      well('X', 'Outra', PERIODS.map(() => 100), undefined, 'Potiguar'),
    ]
    const ds: Dataset = { wells, periods: PERIODS }
    const r = analyze(ds, { operator: 'Op', field: '' }, P).find((x) => x.id === 'A')!
    assert.equal(r.peers.criterion, 'basin-band')
    assert.deepEqual([r.peers.rateMin, r.peers.rateMax, r.peers.baseRate], [50, 200, 100])
    assert.equal(r.peers.count, 3, 'P-1 (60), P-2 (100) e P-3 (190); fora: P-0, P-4, a mesma operadora e a outra bacia')
    const s = similarPeers(ds, wells[0]!, P)
    assert.deepEqual(s.wells.map((w) => w.well.id), ['P-2', 'P-1', 'P-3'], 'do mais próximo ao mais distante em vazão')
  })

  it('com poucos na faixa, alarga para a bacia inteira', () => {
    const r = run([well('A', 'Op', PERIODS.map(() => 100)), ...peers([10, 20, 100, 900])])
    assert.equal(r.peers.criterion, 'basin')
    assert.equal(r.peers.count, 4)
    assert.equal(r.peers.rateMin, null)
  })
})

describe('ordem da fila', () => {
  it('ordena pelo R$ em risco', () => {
    const wells = [
      well('A', 'Op', [100, 100, 100, 100, 100, 90]),
      well('B', 'Op', [10, 10, 10, 10, 10, 5]),
      well('C', 'Op', [300, 300, 300, 300, 300, 290]),
      ...peers([10, 50, 100, 200, 300]),
    ]
    const ranked = analyze({ wells, periods: PERIODS }, { operator: 'Op', field: '' }, P)
    assert.deepEqual(ranked.map((r) => r.id), ['A', 'C', 'B'])
    for (let i = 1; i < ranked.length; i++) assert.ok(ranked[i - 1]!.loss >= ranked[i]!.loss)
  })
})

describe('meses faltando no banco', () => {
  it('só há mês anterior se for o mês de calendário imediatamente anterior', () => {
    assert.equal(previousPeriodOf(PERIODS), '2026-05')
    assert.equal(previousPeriodOf(GAP), null)
    assert.equal(previousPeriodOf(['2026-12', '2027-01']), '2026-12', 'a virada de ano conta como seguido')
    assert.equal(previousPeriodOf(['2026-10']), null)
  })

  it('a curva mede o declínio por mês de calendário, não por posição na lista', () => {
    const gapPeriods = ['2026-01', '2026-02', '2026-03', '2026-05', '2026-08']
    const history = gapPeriods.map((per, index) => ({ index, t: monthNumber(per), rate: 100 * 0.95 ** (monthNumber(per) - monthNumber('2026-01')) }))
    const curve = fitDeclineCurve(history, gapPeriods, 4, P)!
    assert.ok(Math.abs(curve.factor - 0.95) < 1e-9, 'declínio de 5% ao mês, mesmo com meses faltando')
    assert.ok(Math.abs(curve.points.at(-1)!.rate - 100 * 0.95 ** 7) < 1e-6, 'ago está 7 meses depois de jan')
  })

  it('com buraco antes do mês da fila, não compara com um "mês anterior" que não é o anterior', () => {
    const ds: Dataset = { wells: [well('A', 'Op', [100, 100, 100, 100, 100, 40], undefined, 'Recôncavo', GAP), ...peers([80, 90, 100]).map((w) => well(w.id, 'Outra', [90, 90, 90, 90, 90, 90], undefined, 'Recôncavo', GAP))], periods: GAP }
    const r = analyze(ds, { operator: 'Op', field: '' }, P)[0]!
    assert.equal(r.previous, null)
    assert.equal(r.expectedSource, 'current')
    assert.equal(r.dev, null)
  })
})

describe('parâmetros salvos antes de uma regra existir', () => {
  const repo = (values: Record<string, unknown>) => ({
    read: () => ({ values: { ...DEFAULT_PARAMS, ...values }, customized: [], updatedAt: null }),
    save: () => {},
    reset: () => {},
  })

  it('um conjunto incoerente salvo não trava a alteração de outro parâmetro', () => {
    const svc = createParametersService(repo({ trendWindow: 2 }) as never)
    assert.doesNotThrow(() => svc.merge({ barrelPrice: 600 }))
  })

  it('mas a alteração que provoca a incoerência continua recusada', () => {
    const svc = createParametersService(repo({}) as never)
    assert.throws(() => svc.merge({ trendWindow: 2 }), /Parâmetros inválidos/)
    assert.throws(() => svc.merge({ curveMinMonths: 8 }), /Parâmetros inválidos/)
  })

  it('o motor usa o menor entre meses mínimos e janela: nunca fica sem curva por regra impossível', () => {
    const rates = [100, 95, 90.25]
    const history = rates.map((rate, index) => ({ index, t: monthNumber(PERIODS[index]!), rate }))
    const curve = fitDeclineCurve(history, PERIODS, 3, { ...P, trendWindow: 2, curveMinMonths: 3 })
    assert.ok(curve && curve.months === 2)
  })
})
