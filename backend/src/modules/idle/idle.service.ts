import type { Database } from '../../database/connection.ts'
import { readDataVersion, readParamsVersion } from '../../database/data-version.ts'
import { HttpError } from '../../shared/http-error.ts'
import { wellKey } from '../locations/locations.parser.ts'
import { createLocationsRepository, type RegistryEntry } from '../locations/locations.repository.ts'
import type { ParamValues } from '../parameters/parameters.definitions.ts'
import { createParametersRepository } from '../parameters/parameters.repository.ts'
import { round, uptimeOf } from '../production/production.metrics.ts'
import { loadDataset } from '../queue/queue.dataset.ts'
import { isProducer, rateOf, type AnpWell, type Dataset } from '../queue/queue.engine.ts'
import { createIdleDecisions, type IdleDecision } from './idle.decisions.ts'
import {
  CONFIDENCE_WEIGHT,
  confidenceOf,
  createNeighborFinder,
  exclusionOf,
  FEATURES,
  featuresOf,
  isRegistryCandidate,
  peerStats,
  quantile,
  returnEvents,
  siteOfRegistry,
  siteOfWell,
  stopAt,
  stopSignals,
  type IdleConfidence,
  type IdleLayer,
  type IdleParams,
  type Neighbor,
  type ReturnEvent,
  type Site,
  type StopInfo,
  type StopSignal,
} from './idle.engine.ts'
import { contributions, crossValidatedResiduals, fitMedianRidge, medianAbs, predict, type RidgeModel } from './idle.model.ts'
import type { IdleDetail, IdleDriver, IdleEvaluation, IdleItem, IdleLayerTotals, IdleMeta, IdleNeighbor } from './idle.types.ts'

/** Meses finais cujas voltas ficam de fora do treino para medir o acerto (RN-84). */
export const TEST_MONTHS = 3
const MIN_TRAIN = 30
const MIN_TEST = 20
/** Percentis do erro que formam a faixa pessimista/otimista. */
const BAND = [0.2, 0.8] as const
const DAYS_PER_YEAR = 365

export function idleParamsOf(v: ParamValues): IdleParams {
  return {
    idleMonths: v.idleMonths,
    radiusKm: v.idleRadiusKm,
    depthBand: v.idleDepthBand / 100,
    registryDiscount: v.idleRegistryDiscount / 100,
    rateMinUptime: v.rateMinUptime / 100,
    minPeers: v.minPeers,
    barrelPrice: v.barrelPrice,
  }
}

type Core = Omit<IdleItem, 'rank' | 'decision'>

interface Entry {
  core: Core
  neighbors: Neighbor[]
  site: Site
  reg: RegistryEntry | undefined
  well: AnpWell | null
  stop: StopInfo | null
  factor: number | null
  method: IdleDetail['method']
  signals: StopSignal[]
  drivers: IdleDriver[]
}

interface Built {
  key: string
  dataset: Dataset
  period: string | null
  evaluation: IdleEvaluation | null
  entries: Map<string, Entry>
  /** Por camada, na ordem do score. */
  ordered: Record<IdleLayer, Entry[]>
}

export interface IdleScope {
  operator?: string
  field?: string
  basin?: string
}

export interface IdleListQuery extends IdleScope {
  layer: IdleLayer
  status: 'active' | 'discarded' | 'all'
  confidence?: IdleConfidence
  search?: string
  sort?: 'score' | 'revenue' | 'idle'
  page: number
  pageSize: number
}

const r2 = (n: number) => round(n, 2)
const r4 = (n: number) => round(n, 4)
const r4n = (n: number | null) => (n === null ? null : round(n, 4))
const normalize = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
const same = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'accent' }) === 0

interface Estimator {
  /** log da razão de retorno prevista para um conjunto de sinais. */
  predict: (x: number[]) => number
  drivers: (x: number[]) => IdleDriver[]
  method: 'model' | 'baseline'
  bandLow: number
  bandHigh: number
  evaluation: Omit<IdleEvaluation, 'uptime'>
}

/**
 * Treina o modelo, mede no teste (voltas dos últimos TEST_MONTHS meses) e decide quem estima:
 * o modelo, se errou menos que a referência ingênua; senão, a referência (RN-84).
 */
export function buildEstimator(samples: { x: number[]; e: ReturnEvent }[], periods: string[]): Estimator {
  const testedOn = periods.slice(-TEST_MONTHS)
  const train = samples.filter((s) => !testedOn.includes(s.e.returnPeriod))
  const test = samples.filter((s) => testedOn.includes(s.e.returnPeriod))
  const medianOf = (ys: number[]) => (ys.length ? quantile([...ys].sort((a, b) => a - b), 0.5) : 0)
  const fit = (xs: number[][], ys: number[]) => fitMedianRidge(xs, ys)
  const bandOf = (residuals: number[]) => {
    const s = [...residuals].sort((a, b) => a - b)
    return s.length >= 10 ? [quantile(s, BAND[0]), quantile(s, BAND[1])] as const : ([Math.log(0.5), Math.log(1.25)] as const)
  }

  let modelError: number | null = null
  let baselineError: number | null = null
  let coverage: number | null = null
  let usesModel = false
  const ready = train.length >= MIN_TRAIN && test.length >= MIN_TEST
  if (ready) {
    const xs = train.map((s) => s.x)
    const ys = train.map((s) => s.e.y)
    const model = fit(xs, ys)
    const base = medianOf(ys)
    const mErr = medianAbs(test.map((s) => s.e.y - predict(model, s.x)))!
    const bErr = medianAbs(test.map((s) => s.e.y - base))!
    usesModel = mErr < bErr
    modelError = Math.exp(mErr) - 1
    baselineError = Math.exp(bErr) - 1
    const [lo, hi] = usesModel ? bandOf(crossValidatedResiduals(xs, ys, fit)) : bandOf(ys.map((y) => y - base))
    const inside = test.filter((s) => {
      const r = s.e.y - (usesModel ? predict(model, s.x) : base)
      return r >= lo && r <= hi
    })
    coverage = inside.length / test.length
  }

  const allX = samples.map((s) => s.x)
  const allY = samples.map((s) => s.e.y)
  const base = medianOf(allY)
  let model: RidgeModel | null = null
  let band: readonly [number, number]
  if (usesModel) {
    model = fit(allX, allY)
    band = bandOf(crossValidatedResiduals(allX, allY, fit))
  } else band = bandOf(allY.map((y) => y - base))

  const evaluation: Omit<IdleEvaluation, 'uptime'> = {
    samples: samples.length,
    trainSamples: train.length,
    testSamples: test.length,
    testedOn,
    modelError: modelError === null ? null : r4(modelError),
    baselineError: baselineError === null ? null : r4(baselineError),
    usesModel,
    baselineFactor: r4(Math.exp(base)),
    bandLow: r4(Math.exp(band[0])),
    bandHigh: r4(Math.exp(band[1])),
    coverage: coverage === null ? null : r4(coverage),
    ready,
  }
  return {
    predict: (x) => (model ? predict(model, x) : base),
    drivers: (x) =>
      model
        ? contributions(model, x)
            .map((c, j) => ({ key: FEATURES[j]!.key, label: FEATURES[j]!.label, weight: r4(c) }))
            .filter((d) => Math.abs(d.weight) >= 0.03)
            .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight))
            .slice(0, 4)
        : [],
    method: model ? 'model' : 'baseline',
    bandLow: Math.exp(band[0]),
    bandHigh: Math.exp(band[1]),
    evaluation,
  }
}

/**
 * Fração média do mês que os poços produzindo em `period` operaram (sem horas informadas, o mês inteiro). A vazão do
 * poço parado é por dia produzido: multiplicar por 365 sem esta fração supõe um poço que nunca para.
 */
export function fleetUptime(dataset: Dataset, period: string): number {
  let sum = 0
  let count = 0
  for (const w of dataset.wells) {
    const m = w.months[period]
    if (!m || m.petroleum <= 0) continue
    sum += m.hours > 0 ? Math.min(1, uptimeOf(m.hours, period)) : 1
    count++
  }
  return count ? sum / count : 1
}

/**
 * Serviço dos poços parados. Calcula tudo de uma vez (camadas, vizinhos, modelo) e guarda em memória até mudar a
 * produção, os parâmetros ou a Tabela de Poços. As decisões são lidas a cada requisição.
 */
export function createIdleService(db: Database) {
  const paramsRepo = createParametersRepository(db)
  const locations = createLocationsRepository(db)
  const decisions = createIdleDecisions(db)
  let built: Built | null = null

  function build(): Built {
    const key = `${readDataVersion(db)}:${readParamsVersion(db)}:${locations.version()}`
    if (built?.key === key) return built
    const dataset = loadDataset(db)
    const { periods } = dataset
    const last = periods.length - 1
    const p = idleParamsOf(paramsRepo.read().values)
    const registry = locations.registry()
    const regOf = (w: AnpWell) => registry.get(wellKey(w.id))
    const sites = new Map(dataset.wells.map((w) => [w.id, siteOfWell(w, regOf(w))]))
    const finder = createNeighborFinder(dataset, sites, p)
    const entries = new Map<string, Entry>()

    let evaluation: IdleEvaluation | null = null
    if (last >= 0) {
      const samples = returnEvents(dataset, p).map((e) => ({
        e,
        x: featuresOf(e.stop, peerStats(finder.find(sites.get(e.well.id)!, e.refIndex), periods, e.stop.lastIndex, p)),
      }))
      const estimator = buildEstimator(samples, periods)
      const uptime = fleetUptime(dataset, periods[last]!)
      evaluation = { ...estimator.evaluation, uptime: r4(uptime) }

      // Camada "com histórico" (RN-80, RN-83).
      const stops: { w: AnpWell; stop: StopInfo; reg: RegistryEntry | undefined }[] = []
      for (const w of dataset.wells) {
        if (!isProducer(w)) continue
        const stop = stopAt(w, periods, last, p)
        if (!stop) continue
        const reg = regOf(w)
        if (exclusionOf(reg)) continue
        stops.push({ w, stop, reg })
      }
      const collective = new Map<string, number>()
      const groupOf = (w: AnpWell, stop: StopInfo) => `${w.operator}\u0000${w.field}\u0000${stop.lastPeriod}`
      for (const { w, stop } of stops) collective.set(groupOf(w, stop), (collective.get(groupOf(w, stop)) ?? 0) + 1)

      for (const { w, stop, reg } of stops) {
        const site = sites.get(w.id)!
        const neighbors = finder.find(site, last)
        const stats = peerStats(neighbors, periods, stop.lastIndex, p)
        const x = featuresOf(stop, stats)
        const logFactor = estimator.predict(x)
        const factor = Math.exp(logFactor)
        const probable = stop.preRate * factor
        const { level, reasons } = confidenceOf(stats, !!reg, stop.preRateSource, p)
        const core = coreOf({
          wellId: w.id,
          layer: 'history',
          operator: w.operator,
          field: w.field,
          basin: w.basin,
          state: w.state,
          situation: reg?.situation || null,
          registered: !!reg,
          lastPeriod: stop.lastPeriod,
          monthsIdle: stop.monthsIdle,
          preRate: stop.preRate,
          preBsw: stop.preBsw,
          low: probable * estimator.bandLow,
          probable,
          high: probable * estimator.bandHigh,
          confidence: level,
          confidenceReasons: reasons,
          stats,
          inQueue: true,
          price: p.barrelPrice,
          uptime,
        })
        entries.set(w.id, {
          core,
          neighbors,
          site,
          reg,
          well: w,
          stop,
          factor,
          method: estimator.method,
          signals: stopSignals(stop, collective.get(groupOf(w, stop)) ?? 1),
          drivers: estimator.drivers(x),
        })
      }

      // Camada "só cadastro" (RN-87): fechado na Tabela de Poços, sem produção no banco.
      const produced = new Set(dataset.wells.map((w) => wellKey(w.id)))
      for (const reg of registry.values()) {
        if (produced.has(reg.key) || !isRegistryCandidate(reg)) continue
        const site = siteOfRegistry(reg)
        const neighbors = finder.find(site, last)
        const stats = peerStats(neighbors, periods, null, p)
        // Sem o mínimo de vizinhos, a mediana seria a vazão de um ou dois poços: ruído, não estimativa.
        if (stats.rates.length < p.minPeers) continue
        const sorted = [...stats.rates].sort((a, b) => a - b)
        const keep = 1 - p.registryDiscount
        const basin = reg.basin || neighbors[0]?.well.basin || ''
        const reasons = ['sem produção no período: a estimativa vem só da vazão dos vizinhos, com desconto', `${stats.rates.length} ${stats.rates.length === 1 ? 'vizinho produzindo' : 'vizinhos produzindo'} para comparar`]
        if (stats.sameFormationRated) reasons.push('vizinho produzindo na mesma formação geológica')
        const core = coreOf({
          wellId: reg.name,
          layer: 'registry',
          operator: reg.operator,
          field: reg.field,
          basin,
          state: reg.state,
          situation: reg.situation || null,
          registered: true,
          lastPeriod: null,
          monthsIdle: null,
          preRate: null,
          preBsw: null,
          low: quantile(sorted, 0.25) * keep,
          probable: quantile(sorted, 0.5) * keep,
          high: quantile(sorted, 0.75) * keep,
          confidence: 'baixa',
          confidenceReasons: reasons,
          stats,
          inQueue: false,
          price: p.barrelPrice,
          uptime,
        })
        entries.set(reg.name, { core, neighbors, site, reg, well: null, stop: null, factor: null, method: 'neighbors', signals: [], drivers: [] })
      }
    }

    const ordered: Record<IdleLayer, Entry[]> = { history: [], registry: [] }
    for (const e of entries.values()) ordered[e.core.layer].push(e)
    for (const list of Object.values(ordered)) list.sort((a, b) => b.core.score - a.core.score || a.core.wellId.localeCompare(b.core.wellId))
    built = { key, dataset, period: periods[last] ?? null, evaluation, entries, ordered }
    return built
  }

  function coreOf(a: {
    wellId: string
    layer: IdleLayer
    operator: string
    field: string
    basin: string
    state: string
    situation: string | null
    registered: boolean
    lastPeriod: string | null
    monthsIdle: number | null
    preRate: number | null
    preBsw: number | null
    low: number
    probable: number
    high: number
    confidence: IdleConfidence
    confidenceReasons: string[]
    stats: ReturnType<typeof peerStats>
    inQueue: boolean
    price: number
    uptime: number
  }): Core {
    const year = (bbl: number) => Math.round(bbl * DAYS_PER_YEAR * a.uptime * a.price)
    const revenueYear = year(a.probable)
    return {
      wellId: a.wellId,
      layer: a.layer,
      operator: a.operator,
      field: a.field,
      basin: a.basin,
      state: a.state,
      situation: a.situation,
      registered: a.registered,
      lastPeriod: a.lastPeriod,
      monthsIdle: a.monthsIdle,
      preRate: a.preRate === null ? null : r2(a.preRate),
      preBsw: r4n(a.preBsw),
      low: r2(a.low),
      probable: r2(a.probable),
      high: r2(a.high),
      revenueLow: year(a.low),
      revenueYear,
      revenueHigh: year(a.high),
      confidence: a.confidence,
      confidenceReasons: a.confidenceReasons,
      peers: a.stats.count,
      sameFormationPeers: a.stats.sameFormation,
      peerMedianRate: a.stats.medianRate === null ? null : r2(a.stats.medianRate),
      score: Math.round(revenueYear * CONFIDENCE_WEIGHT[a.confidence]),
      inQueue: a.inQueue,
    }
  }

  const inScope = (c: Core, s: IdleScope) =>
    (!s.operator || same(c.operator, s.operator)) && (!s.field || same(c.field, s.field)) && (!s.basin || same(c.basin, s.basin))

  function scoped(b: Built, s: IdleScope, layer: IdleLayer): Entry[] {
    return b.ordered[layer].filter((e) => inScope(e.core, s))
  }

  function totalsOf(list: Entry[], discarded: Map<string, IdleDecision>): IdleLayerTotals {
    let wells = 0
    let probable = 0
    let revenueYear = 0
    for (const e of list) {
      if (discarded.get(e.core.wellId)?.status === 'Descartado') continue
      wells++
      probable += e.core.probable
      revenueYear += e.core.revenueYear
    }
    return { wells, probable: r2(probable), revenueYear }
  }

  function requireScope(s: IdleScope) {
    if (!s.operator && !s.field && !s.basin) throw HttpError.badRequest('Parâmetros inválidos.', [{ param: 'operator', message: 'Informe a operadora, o campo ou a bacia.' }])
  }

  function neighborOut(n: Neighbor): IdleNeighbor {
    return {
      wellId: n.well.id,
      operator: n.well.operator,
      field: n.well.field,
      latitude: n.site.latitude,
      longitude: n.site.longitude,
      distanceKm: n.distanceKm === null ? null : r2(n.distanceKm),
      sameField: n.sameField,
      sameFormation: n.sameFormation,
      depth: n.site.depth,
      formation: n.site.formation,
      rate: n.rate === null ? null : r2(n.rate),
      petroleum: r2(n.petroleum),
    }
  }

  function detailOf(b: Built, e: Entry, rank: number, decision: IdleDecision | null): IdleDetail {
    const { periods } = b.dataset
    const series = e.well
      ? periods.map((period) => {
          const m = e.well!.months[period]
          const r = rateOf(m, period)
          return {
            period,
            petroleum: r2(m?.petroleum ?? 0),
            water: r2(m?.water ?? 0),
            uptime: r4(m && m.petroleum > 0 ? (m.hours > 0 ? uptimeOf(m.hours, period) : 1) : 0),
            rate: r ? r2(r.rate) : null,
          }
        })
      : []
    return {
      ...e.core,
      rank,
      decision,
      latitude: e.site.latitude,
      longitude: e.site.longitude,
      depth: e.site.depth,
      formation: e.site.formation,
      category: e.reg?.category ?? '',
      reclassification: e.reg?.reclassification ?? '',
      factor: e.factor === null ? null : r4(e.factor),
      method: e.method,
      signals: e.signals,
      drivers: e.drivers,
      neighbors: e.neighbors.map(neighborOut),
      series,
    }
  }

  return {
    warm() {
      build()
    },

    evaluation(): IdleEvaluation | null {
      return build().evaluation
    },

    /** Mês de referência: o mais recente do banco, em que os vizinhos produziram. */
    period(): string | null {
      return build().period
    },

    list(q: IdleListQuery): { data: IdleItem[]; meta: IdleMeta } {
      requireScope(q)
      const b = build()
      const decided = decisions.map()
      const all = scoped(b, q, q.layer)
      const search = q.search ? normalize(q.search) : ''
      const counts: Record<IdleConfidence, number> = { alta: 0, média: 0, baixa: 0 }
      let rows = all.map((e, i) => ({ ...e.core, rank: i + 1, decision: decided.get(e.core.wellId) ?? null }))
      rows = rows.filter((r) => {
        const discarded = r.decision?.status === 'Descartado'
        if (q.status === 'active' && discarded) return false
        if (q.status === 'discarded' && !discarded) return false
        if (search && !normalize(`${r.wellId} ${r.field} ${r.operator}`).includes(search)) return false
        counts[r.confidence]++
        return !q.confidence || r.confidence === q.confidence
      })
      if (q.sort === 'revenue') rows.sort((a, z) => z.revenueYear - a.revenueYear || a.rank - z.rank)
      else if (q.sort === 'idle') rows.sort((a, z) => (z.monthsIdle ?? -1) - (a.monthsIdle ?? -1) || a.rank - z.rank)
      const start = (q.page - 1) * q.pageSize
      return {
        data: rows.slice(start, start + q.pageSize),
        meta: {
          operator: q.operator ?? '',
          field: q.field ?? '',
          basin: q.basin ?? '',
          period: b.period,
          layer: q.layer,
          totals: { history: totalsOf(scoped(b, q, 'history'), decided), registry: totalsOf(scoped(b, q, 'registry'), decided) },
          counts,
          evaluation: b.evaluation,
          page: q.page,
          pageSize: q.pageSize,
          total: rows.length,
          totalPages: Math.max(1, Math.ceil(rows.length / q.pageSize)),
        },
      }
    },

    detail(wellId: string): IdleDetail {
      const b = build()
      const e = b.entries.get(wellId) ?? [...b.entries.values()].find((x) => x.core.wellId.toLowerCase() === wellId.toLowerCase())
      if (!e) throw HttpError.notFound(`O poço ${wellId} não está entre os poços parados.`)
      const list = b.ordered[e.core.layer]
      return detailOf(b, e, list.indexOf(e) + 1, decisions.map().get(e.core.wellId) ?? null)
    },

    /** Os poços parados mais valiosos do escopo e os totais, para o dossiê do campo (RN-89). */
    area(s: IdleScope, top = 10) {
      requireScope(s)
      const b = build()
      const decided = decisions.map()
      const active = (list: Entry[]) => list.filter((e) => decided.get(e.core.wellId)?.status !== 'Descartado')
      const history = active(scoped(b, s, 'history'))
      let wells = 0
      let petroleum = 0
      if (b.period)
        for (const w of b.dataset.wells) {
          const m = w.months[b.period]
          if (!m || m.petroleum <= 0) continue
          if ((s.operator && !same(w.operator, s.operator)) || (s.field && !w.fields.some((f) => same(f, s.field!))) || (s.basin && !same(w.basin, s.basin))) continue
          wells++
          petroleum += m.petroleum
        }
      return {
        period: b.period,
        current: { wells, petroleum: r2(petroleum) },
        evaluation: b.evaluation,
        totals: { history: totalsOf(history, decided), registry: totalsOf(scoped(b, s, 'registry'), decided) },
        top: history.slice(0, top).map((e) => detailOf(b, e, b.ordered.history.indexOf(e) + 1, decided.get(e.core.wellId) ?? null)),
        byConfidence: history.reduce<Record<IdleConfidence, number>>((acc, e) => ((acc[e.core.confidence] += 1), acc), { alta: 0, média: 0, baixa: 0 }),
      }
    },

    /** Campos e bacias com poços parados (fora os descartados, como nas somas), para o modo "Por campo ou bacia". */
    areas() {
      const b = build()
      const decided = decisions.map()
      const fields = new Map<string, { field: string; basin: string; history: number; registry: number; revenueYear: number }>()
      const basins = new Map<string, { basin: string; history: number; registry: number; revenueYear: number }>()
      for (const e of b.entries.values()) {
        const c = e.core
        if (decided.get(c.wellId)?.status === 'Descartado') continue
        if (c.field) {
          const f = fields.get(c.field) ?? { field: c.field, basin: c.basin, history: 0, registry: 0, revenueYear: 0 }
          f[c.layer]++
          if (c.layer === 'history') f.revenueYear += c.revenueYear
          fields.set(c.field, f)
        }
        if (c.basin) {
          const g = basins.get(c.basin) ?? { basin: c.basin, history: 0, registry: 0, revenueYear: 0 }
          g[c.layer]++
          if (c.layer === 'history') g.revenueYear += c.revenueYear
          basins.set(c.basin, g)
        }
      }
      const byValue = <T extends { revenueYear: number; history: number; registry: number }>(a: T, z: T) => z.revenueYear - a.revenueYear || z.history + z.registry - (a.history + a.registry)
      return { period: b.period, fields: [...fields.values()].sort(byValue), basins: [...basins.values()].sort(byValue) }
    },

    /** Códigos dos poços parados "com histórico" da operadora, para o selo na fila (RN-89). */
    ids(operator: string): string[] {
      return build().ordered.history.filter((e) => same(e.core.operator, operator)).map((e) => e.core.wellId)
    },

    decisions,
  }
}

export type IdleService = ReturnType<typeof createIdleService>
