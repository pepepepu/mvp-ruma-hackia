import type { Database } from '../../database/connection.ts'
import { readDataVersion, readParamsVersion } from '../../database/data-version.ts'
import { HttpError } from '../../shared/http-error.ts'
import { createParametersRepository } from '../parameters/parameters.repository.ts'
import { toEngineParams } from '../parameters/parameters.service.ts'
import { round } from '../production/production.metrics.ts'
import { loadDataset } from '../queue/queue.dataset.ts'
import { ALL_OPERATORS, analyze, type AlertState, type Dataset, type EngineParams, type RankedWell } from '../queue/queue.engine.ts'
import { auc, contributions, featuresOf, FEATURES, isCandidate, precisionAt, score, train, type LogisticModel, type Sample } from './radar.model.ts'

export const TOP_SHARE = 0.1
const BINS = 10

export type RadarLevel = 'alta' | 'média' | 'baixa'

export interface RadarDriver {
  key: string
  label: string
  weight: number
}

export interface RadarItem {
  rank: number
  wellId: string
  operator: string
  field: string
  basin: string
  state: string
  alert: AlertState
  petroleum: number
  dev: number | null
  uptime: number
  probability: number
  score: number
  level: RadarLevel
  drivers: RadarDriver[]
}

export interface RadarEvaluation {
  trainedOn: string[]
  testedOn: string
  checkedWith: string
  samples: number
  testSamples: number
  baseRate: number
  auc: number | null
  topShare: number
  precisionTop: number
  recallTop: number
  heuristicPrecisionTop: number
  lift: number
}

export interface RadarMeta {
  operator: string
  field: string
  period: string | null
  targetPeriod: string | null
  ready: boolean
  evaluation: RadarEvaluation | null
}

interface Snapshot {
  periods: string[]
  byId: Map<string, RankedWell>
}

interface Calibration {
  edges: number[]
  rates: number[]
  high: number
  medium: number
}

export interface HistoryPoint {
  period: string
  alert: AlertState
  loss: number
}

interface Built {
  key: string
  history: Map<string, HistoryPoint[]>
  period: string
  targetPeriod: string
  evaluation: RadarEvaluation | null
  items: Map<string, Omit<RadarItem, 'rank'>>
}

const nextPeriod = (period: string) => {
  const y = Number(period.slice(0, 4))
  const m = Number(period.slice(5, 7))
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)))] ?? 0

function calibrate(scores: number[], labels: (0 | 1)[]): Calibration {
  const sorted = [...scores].sort((a, b) => a - b)
  const edges = Array.from({ length: BINS - 1 }, (_, i) => quantile(sorted, (i + 1) / BINS))
  const hits = new Array<number>(BINS).fill(0)
  const counts = new Array<number>(BINS).fill(0)
  scores.forEach((s, i) => {
    const b = binOf(edges, s)
    counts[b]!++
    hits[b]! += labels[i]!
  })
  const total = labels.reduce<number>((a, y) => a + y, 0) / Math.max(labels.length, 1)
  const rates = counts.map((c, b) => (c ? (hits[b]! + total) / (c + 1) : total))
  for (let b = 1; b < BINS; b++) rates[b] = Math.max(rates[b]!, rates[b - 1]!)
  return { edges, rates, high: quantile(sorted, 1 - TOP_SHARE), medium: quantile(sorted, 0.75) }
}

function binOf(edges: number[], s: number): number {
  let b = 0
  while (b < edges.length && s > edges[b]!) b++
  return b
}

export function createRadarService(db: Database) {
  const paramsRepo = createParametersRepository(db)
  let built: Built | null = null

  function snapshots(dataset: Dataset, p: EngineParams): Snapshot[] {
    return dataset.periods.map((_, k) => {
      const periods = dataset.periods.slice(0, k + 1)
      const ranked = k < 2 ? [] : analyze({ wells: dataset.wells, periods }, { operator: ALL_OPERATORS, field: '' }, p)
      return { periods, byId: new Map(ranked.map((r) => [r.id, r])) }
    })
  }

  function samplesAt(snaps: Snapshot[], k: number, p: EngineParams) {
    const next = snaps[k + 1]?.byId
    const out: (Sample & { r: RankedWell })[] = []
    for (const r of snaps[k]!.byId.values()) {
      if (!isCandidate(r)) continue
      const past = snaps.slice(0, k).map((s) => s.byId.get(r.id)?.state ?? null)
      const x = featuresOf(r, snaps[k]!.periods, past, p)
      out.push({ x, y: next?.get(r.id)?.state === 'Investigar' ? 1 : 0, r })
    }
    return out
  }

  function build(): Built | null {
    const dataVersion = readDataVersion(db)
    const paramsVersion = readParamsVersion(db)
    const key = `${dataVersion}:${paramsVersion}`
    if (built?.key === key) return built
    const dataset = loadDataset(db)
    const p = toEngineParams(paramsRepo.read().values)
    const last = dataset.periods.length - 1
    const period = dataset.periods[last]
    if (!period || last < 4) {
      built = period ? { key, history: new Map(), period, targetPeriod: nextPeriod(period), evaluation: null, items: new Map() } : null
      return built
    }
    const snaps = snapshots(dataset, p)
    const history = new Map<string, HistoryPoint[]>()
    for (const snap of snaps) {
      const per = snap.periods.at(-1)!
      for (const r of snap.byId.values()) {
        if (r.petroleum <= 0 && r.state !== 'Investigar') continue
        let list = history.get(r.id)
        if (!list) history.set(r.id, (list = []))
        list.push({ period: per, alert: r.state, loss: Math.round(r.loss) })
      }
    }
    const first = 3
    const test = last - 1
    const trainSet: Sample[] = []
    for (let k = first; k < test; k++) trainSet.push(...samplesAt(snaps, k, p))
    const testSet = samplesAt(snaps, test, p)

    let evaluation: RadarEvaluation | null = null
    let calibration: Calibration | null = null
    if (trainSet.length && testSet.length) {
      const holdout = train(trainSet)
      const scores = testSet.map((s) => score(holdout, s.x))
      const labels = testSet.map((s) => s.y)
      const k = Math.max(1, Math.round(testSet.length * TOP_SHARE))
      const top = precisionAt(scores, labels, k)
      const observe = FEATURES.findIndex((f) => f.key === 'observe')
      const dev = FEATURES.findIndex((f) => f.key === 'dev')
      const heuristic = precisionAt(testSet.map((s) => s.x[observe]! + s.x[dev]! * 0.01), labels, k)
      const baseRate = labels.reduce<number>((a, y) => a + y, 0) / labels.length
      evaluation = {
        trainedOn: dataset.periods.slice(first, test),
        testedOn: dataset.periods[test]!,
        checkedWith: period,
        samples: trainSet.length,
        testSamples: testSet.length,
        baseRate: round(baseRate, 4),
        auc: (() => {
          const a = auc(scores, labels)
          return a === null ? null : round(a, 4)
        })(),
        topShare: TOP_SHARE,
        precisionTop: round(top.precision, 4),
        recallTop: round(top.recall, 4),
        heuristicPrecisionTop: round(heuristic.precision, 4),
        lift: round(baseRate ? top.precision / baseRate : 0, 2),
      }
      calibration = calibrate(scores, labels)
    }

    const finalSet = [...trainSet, ...testSet]
    const model: LogisticModel | null = finalSet.some((s) => s.y === 1) ? train(finalSet) : null
    const items = new Map<string, Omit<RadarItem, 'rank'>>()
    if (model) {
      const current = samplesAt(snaps, last, p)
      const scores = current.map((s) => score(model, s.x))
      const cal = calibration ?? calibrate(scores, current.map(() => 0))
      current.forEach((s, i) => {
        const sc = scores[i]!
        const contrib = contributions(model, s.x)
        const drivers = contrib
          .map((c, j) => ({ key: FEATURES[j]!.key, label: FEATURES[j]!.label, weight: round(c, 4) }))
          .filter((d) => d.weight > 0.05)
          .sort((a, b) => b.weight - a.weight)
          .slice(0, 3)
        const r = s.r
        items.set(r.id, {
          wellId: r.id,
          operator: r.well.operator,
          field: r.well.field,
          basin: r.well.basin,
          state: r.well.state,
          alert: r.state,
          petroleum: round(r.petroleum),
          dev: r.dev === null ? null : round(r.dev),
          uptime: round(r.uptime),
          probability: round(cal.rates[binOf(cal.edges, sc)]!, 4),
          score: round(sc, 6),
          level: sc >= cal.high ? 'alta' : sc >= cal.medium ? 'média' : 'baixa',
          drivers,
        })
      })
    }
    built = { key, history, period, targetPeriod: nextPeriod(period), evaluation, items }
    return built
  }

  function meta(operator: string, field: string, b: Built | null): RadarMeta {
    return { operator, field, period: b?.period ?? null, targetPeriod: b?.targetPeriod ?? null, ready: !!b?.evaluation, evaluation: b?.evaluation ?? null }
  }

  return {
    warm() {
      build()
    },

    list(q: { operator: string; field?: string; page: number; pageSize: number; level?: RadarLevel }) {
      const b = build()
      const field = q.field ?? ''
      const all = [...(b?.items.values() ?? [])]
        .filter((i) => i.operator === q.operator && (!field || i.field === field))
        .sort((a, z) => z.score - a.score || a.wellId.localeCompare(z.wellId))
        .map((i, n) => ({ ...i, rank: n + 1 }))
      const counts = { alta: 0, média: 0, baixa: 0 }
      for (const i of all) counts[i.level]++
      const filtered = q.level ? all.filter((i) => i.level === q.level) : all
      const start = (q.page - 1) * q.pageSize
      return {
        data: filtered.slice(start, start + q.pageSize),
        meta: {
          ...meta(q.operator, field, b),
          counts,
          page: q.page,
          pageSize: q.pageSize,
          total: filtered.length,
          totalPages: Math.max(1, Math.ceil(filtered.length / q.pageSize)),
        },
      }
    },

    well(wellId: string) {
      const b = build()
      const item = b?.items.get(wellId)
      if (!b) throw HttpError.notFound('Não há produção no banco.')
      return { meta: meta(item?.operator ?? '', '', b), data: item ?? null }
    },

    byWell(): Map<string, Omit<RadarItem, 'rank'>> {
      return build()?.items ?? new Map()
    },

    history(): Map<string, HistoryPoint[]> {
      return build()?.history ?? new Map()
    },
  }
}

export type RadarService = ReturnType<typeof createRadarService>
