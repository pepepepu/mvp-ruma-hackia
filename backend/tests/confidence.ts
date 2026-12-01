import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { DEFAULT_ENGINE_PARAMS as P } from '../src/modules/parameters/parameters.service.ts'
import { daysInPeriod } from '../src/modules/production/production.metrics.ts'
import { analyze, fitDeclineCurve, monthNumber, selectFitPoints, type AnpWell, type Dataset, type RankedWell } from '../src/modules/queue/queue.engine.ts'

/** Dez meses do banco. Poço que já produz no primeiro (índice 0) tem início desconhecido e conta como maduro. */
const MONTHS = (n: number) => Array.from({ length: n }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`)
const PERIODS = MONTHS(10)

/** Poço que começa no mês `start` (índice) e produz as vazões dadas, mês a mês, operando o mês inteiro. */
function well(id: string, operator: string, start: number, rates: number[], periods = PERIODS, basin = 'Recôncavo'): AnpWell {
  const months: AnpWell['months'] = {}
  rates.forEach((r, i) => {
    const per = periods[start + i]!
    months[per] = { petroleum: r, water: r, gasTotal: 0, hours: daysInPeriod(per) * 24 }
  })
  return { id, operatorName: id, state: 'BA', basin, field: 'F', fields: ['F'], operator, contract: '', installation: '', installationType: '', stream: '', api: null, months }
}

const queue = (wells: AnpWell[], periods = PERIODS): RankedWell[] => analyze({ wells, periods } as Dataset, { operator: 'Op', field: '' }, P)
const find = (wells: AnpWell[], id = 'A', periods = PERIODS) => queue(wells, periods).find((r) => r.id === id)!

/** Três poços de outra operadora que começam no mês 2 e caem para 70%, 75% e 80% do pico no mês seguinte. */
const TYPICAL_PEERS = [0.7, 0.75, 0.8].map((r, i) => well(`P-${i}`, 'Outra', 2, [200, 200 * r, 200 * r * 0.9, 200 * r * 0.8, 200 * r * 0.7, 200 * r * 0.6, 200 * r * 0.5, 200 * r * 0.4]))

describe('ajuste a partir do pico (poço jovem)', () => {
  // Começa no mês 2 (8 meses de produção no mês 9): sobe, bate o pico em maio e cai 10% ao mês.
  const rates = [50, 100, 300, 270, 243, 218.7, 196.83, 177.147]
  const a = well('A', 'Op', 2, rates)

  it('descarta os meses antes do pico: a curva sai do pico, não da subida', () => {
    const r = find([a])
    assert.equal(r.age, 8)
    assert.equal(r.expectedSource, 'curve')
    assert.equal(r.fitRestart, 'young')
    assert.equal(r.peakPeriod, '2026-05')
    assert.equal(r.curve!.from, '2026-05', 'a curva começa no pico')
    assert.equal(r.curve!.months, 5, 'os meses de subida (jan a abr) ficam de fora')
    assert.ok(Math.abs(r.curve!.factor - 0.9) < 1e-6)
    assert.ok(Math.abs(r.expectedRate! - 300 * 0.9 ** 5) < 1e-6)
  })

  it('com a janela inteira, a subida puxaria a curva para cima: o ajuste antigo dava outro resultado', () => {
    const history = rates.slice(0, 7).map((rate, i) => ({ index: i + 2, t: monthNumber(PERIODS[i + 2]!), rate }))
    const old = fitDeclineCurve(history, PERIODS, 9, P)!
    assert.ok(old.factor > 0.9 + 0.01 || old.clamped, 'a subida incluída faria o fator subir ou ser limitado')
    assert.ok(old.months === 6 && selectFitPoints(history, true, P).points.length === 5)
  })

  it('idade ≥ 6 com 5 pontos após o pico: confiança normal', () => {
    const r = find([a])
    assert.equal(r.confianca, 'normal')
    assert.equal(r.motivo_confianca, null)
  })
})

describe('poço com 2 meses de produção', () => {
  // Começa no mês 8: pico no mês 8, mês 9 é o avaliado. k = 1 mês após o pico.
  const mk = (current: number) => well('A', 'Op', 8, [400, current])

  it('usa a curva-tipo dos parecidos: pico × mediana de r(1)', () => {
    const r = find([mk(300), ...TYPICAL_PEERS])
    assert.equal(r.age, 2)
    assert.equal(r.curve, null, 'sem curva própria')
    assert.equal(r.expectedSource, 'typical')
    assert.equal(r.typical!.count, 3)
    assert.equal(r.typical!.scope, 'basin')
    assert.equal(r.typical!.peak, '2026-09')
    assert.ok(Math.abs(r.typical!.ratio - 0.75) < 1e-9, 'mediana de 0,70, 0,75 e 0,80')
    assert.ok(Math.abs(r.expectedRate! - 400 * 0.75) < 1e-9)
    assert.equal(r.confianca, 'baixa')
    assert.equal(r.motivo_confianca, 'Poço novo (2 meses de produção)')
    assert.deepEqual(r.typical!.points.map((x) => x.period), ['2026-09', '2026-10'])
  })

  it('queda de até 30% frente à curva-tipo: no máximo Observar', () => {
    // esperado 300; real 240 = −20% (passaria de Investigar, a −10%, sem a regra de confiança)
    const r = find([mk(240), ...TYPICAL_PEERS])
    assert.ok(Math.abs(r.dev! + 0.2) < 1e-9)
    assert.equal(r.state, 'Observar')
    assert.ok(r.reasons.some((x) => x.kind === 'confidence' && /limitada a Observar/.test(x.text)))
  })

  it('mais de 30% abaixo da curva-tipo: pode ser Investigar', () => {
    const r = find([mk(150), ...TYPICAL_PEERS]) // −50%
    assert.equal(r.state, 'Investigar')
  })

  it('o R$ em risco mostrado é o inteiro; o peso só entra na ordem', () => {
    const r = find([mk(150), ...TYPICAL_PEERS])
    assert.ok(r.loss > 0)
    assert.equal(r.adjustedLoss, Math.round(r.loss * 0.5))
  })
})

describe('poço maduro estável', () => {
  it('mantém os últimos 6 meses válidos, sem pico nem confiança baixa (igual ao método anterior)', () => {
    const rates = Array.from({ length: 10 }, (_, i) => 100 * 0.97 ** i)
    const r = find([well('A', 'Op', 0, rates)])
    const history = rates.slice(0, 9).map((rate, index) => ({ index, t: monthNumber(PERIODS[index]!), rate }))
    const old = fitDeclineCurve(history, PERIODS, 9, P)!
    assert.equal(r.age, null)
    assert.equal(r.fitRestart, null)
    assert.equal(r.peakPeriod, null)
    assert.equal(r.curve!.months, 6)
    assert.equal(r.curve!.from, '2026-04')
    assert.equal(r.expectedRate, old.points.at(-1)!.rate)
    assert.equal(r.confianca, 'normal')
    assert.equal(r.state, 'Pode esperar')
    assert.equal(r.adjustedLoss, r.loss)
  })
})

describe('salto de vazão após intervenção', () => {
  it('+40% reinicia o ajuste no salto (ou no pico depois dele)', () => {
    // maduro (produz desde o 1º mês): cai 2% ao mês, ganha +40% no mês 6 e volta a cair 4% ao mês
    const rates = [100, 98, 96, 94, 92, 90, 126, 121, 116, 111, 106, 102]
    const periods = MONTHS(12)
    const r = find([well('A', 'Op', 0, rates, periods)], 'A', periods)
    assert.equal(r.fitRestart, 'jump')
    assert.equal(r.curve!.from, '2026-07', 'a curva começa no salto, que é também o pico')
    assert.equal(r.curve!.months, 5, 'jul a nov; os meses antes do salto ficam de fora')
    assert.ok(r.curve!.factor < 0.97 && r.curve!.factor > 0.94)
    assert.equal(r.peakPeriod, '2026-07')
  })

  it('salto de até 30% não reinicia nada', () => {
    const rates = [100, 100, 100, 100, 100, 100, 125, 125, 125, 125]
    const r = find([well('A', 'Op', 0, rates)])
    assert.equal(r.fitRestart, null)
    assert.equal(r.curve!.months, 6)
  })

  it('o limiar do salto é um parâmetro', () => {
    const rates = [100, 100, 100, 100, 100, 100, 125, 125, 125, 125]
    const strict = analyze({ wells: [well('A', 'Op', 0, rates)], periods: PERIODS }, { operator: 'Op', field: '' }, { ...P, jumpThreshold: 0.2 })[0]!
    assert.equal(strict.fitRestart, 'jump')
  })
})

describe('poço novo sem parecidos suficientes', () => {
  it('fica como "Sem referência", sem R$ em risco, e vai para o fim da fila', () => {
    const wells = [
      well('A', 'Op', 8, [400, 150]), // novo; só 2 candidatos abaixo
      well('P-0', 'Outra', 2, [200, 150, 120, 100, 90, 80, 70, 60]),
      well('P-1', 'Outra', 2, [200, 140, 120, 100, 90, 80, 70, 60]),
      well('B', 'Op', 0, Array(10).fill(100)),
      well('C', 'Op', 0, [100, 100, 100, 100, 100, 100, 100, 100, 100, 60]),
    ]
    const ranked = queue(wells)
    const a = ranked.find((r) => r.id === 'A')!
    assert.equal(a.state, 'Sem referência')
    assert.equal(a.expectedRate, null)
    assert.equal(a.expectedSource, null)
    assert.equal(a.loss, 0)
    assert.equal(a.adjustedLoss, 0)
    assert.equal(a.confianca, 'baixa')
    assert.ok(a.reasons.some((x) => x.kind === 'confidence' && /Sem referência/.test(x.text)))
    assert.equal(ranked.at(-1)!.id, 'A', 'no fim, mesmo atrás de poços com R$ 0')
  })

  it('o estado alarga de bacia para estado quando a bacia tem poucos candidatos', () => {
    const wells = [well('A', 'Op', 8, [400, 300]), ...TYPICAL_PEERS.map((w) => ({ ...w, basin: 'Outra bacia' }))]
    const r = find(wells)
    assert.equal(r.expectedSource, 'typical')
    assert.equal(r.typical!.scope, 'state')
  })

  it('poço da mesma operadora pode ser candidato; o próprio poço não', () => {
    const own = TYPICAL_PEERS.map((w, i) => ({ ...w, id: `Q-${i}`, operator: 'Op' }))
    const r = find([well('A', 'Op', 8, [400, 300]), ...own])
    assert.equal(r.typical!.count, 3)
  })
})

describe('ordem pela confiança', () => {
  // LOW: novo, esperado 300 (curva-tipo), real 150 → perda 150 bbl/dia. M: maduro, esperado 200, real 90 → perda 110.
  const wells = () => [well('LOW', 'Op', 8, [400, 150]), well('M', 'Op', 0, [...Array(9).fill(200), 90]), ...TYPICAL_PEERS]

  it('o poço de confiança baixa perde para um de perda menor e confiança normal, mas mostra o R$ em risco inteiro', () => {
    const ranked = queue(wells())
    const low = ranked.find((r) => r.id === 'LOW')!
    const m = ranked.find((r) => r.id === 'M')!
    assert.equal(low.confianca, 'baixa')
    assert.equal(m.confianca, 'normal')
    assert.ok(low.loss > m.loss, 'o R$ em risco mostrado de LOW é maior')
    assert.ok(low.adjustedLoss < m.adjustedLoss, 'mas o ajustado (× 0,5) é menor')
    assert.ok(ranked.findIndex((r) => r.id === 'M') < ranked.findIndex((r) => r.id === 'LOW'))
  })

  it('peso 1 desliga o desconto: ordena pelo R$ em risco, como antes', () => {
    const ranked = analyze({ wells: wells(), periods: PERIODS }, { operator: 'Op', field: '' }, { ...P, confidenceWeight: 1 })
    assert.ok(ranked.findIndex((r) => r.id === 'LOW') < ranked.findIndex((r) => r.id === 'M'))
    assert.ok(ranked.every((r) => r.adjustedLoss === r.loss))
  })
})
