import type { Database } from '../../database/connection.ts'
import { readDataVersion, readParamsVersion } from '../../database/data-version.ts'
import { HttpError } from '../../shared/http-error.ts'
import { createDecisionsRepository } from '../decisions/decisions.repository.ts'
import type { Decision } from '../decisions/decisions.types.ts'
import { createParametersRepository } from '../parameters/parameters.repository.ts'
import { toEngineParams } from '../parameters/parameters.service.ts'
import { bswOf, round, uptimeOf } from '../production/production.metrics.ts'
import { queueCsv } from './queue.csv.ts'
import { loadDataset } from './queue.dataset.ts'
import {
  ALERT_STATES,
  analyze,
  fieldsOf,
  previousPeriodOf,
  similarPeers,
  rateOf,
  statusOf,
  STATUSES,
  summarizeFields,
  summarizeOperators,
  totalLoss,
  totalOf,
  type AlertState,
  type Dataset,
  type EngineParams,
  type RankedWell,
  type Scope,
  type Status,
} from './queue.engine.ts'
import type { QueueListQuery, QueueScopeQuery } from './queue.schemas.ts'
import type { NeighborsResponse, QueueItem, QueueMeta, QueuePage, QueueSummary, QueueWellDetail } from './queue.types.ts'

const MAX_CACHED_QUEUES = 50
const TOP_LOSSES = 10

const r6 = (n: number) => round(n, 6)
const r6n = (n: number | null) => (n === null ? null : round(n, 6))

/** Minúsculas e sem acento, para a busca. */
const normalize = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const pagination = (total: number, page: number, pageSize: number) => ({
  page,
  pageSize,
  total,
  totalPages: Math.ceil(total / pageSize),
})

export interface QueueImpact {
  wells: number
  byAlert: Record<AlertState, number>
  loss: number
  investigateLoss: number
}

function impactOf(ranked: RankedWell[]): QueueImpact {
  const byAlert = Object.fromEntries(ALERT_STATES.map((s) => [s, 0])) as Record<AlertState, number>
  let investigateLoss = 0
  for (const r of ranked) {
    byAlert[r.state]++
    if (r.state === 'Investigar') investigateLoss += r.loss
  }
  return { wells: ranked.length, byAlert, loss: totalLoss(ranked), investigateLoss }
}

/**
 * Serviço da fila. Lê a produção do banco uma vez, guarda em memória e só relê quando a versão dos dados muda
 * (importação ou remoção de mês). Cada fila calculada (operadora + campo) também fica em cache, e todas são
 * descartadas quando os parâmetros mudam.
 * As decisões são lidas a cada requisição e sobrepostas à fila, porque mudam com frequência e são baratas.
 */
export function createQueueService(db: Database) {
  const decisionsRepo = createDecisionsRepository(db)
  const paramsRepo = createParametersRepository(db)
  let data: { version: number; dataset: Dataset } | null = null
  let calc: { dataVersion: number; paramsVersion: number; params: EngineParams; queues: Map<string, RankedWell[]> } | null = null

  function current() {
    const dataVersion = readDataVersion(db)
    if (!data || data.version !== dataVersion) data = { version: dataVersion, dataset: loadDataset(db) }
    const paramsVersion = readParamsVersion(db)
    if (!calc || calc.dataVersion !== dataVersion || calc.paramsVersion !== paramsVersion)
      calc = { dataVersion, paramsVersion, params: toEngineParams(paramsRepo.read().values), queues: new Map() }
    return { dataset: data.dataset, params: calc.params, queues: calc.queues }
  }

  function rankedFor(scope: Scope): RankedWell[] {
    const c = current()
    const key = `${scope.operator}\u0000${scope.field}`
    let ranked = c.queues.get(key)
    if (!ranked) {
      if (c.queues.size >= MAX_CACHED_QUEUES) c.queues.clear()
      ranked = analyze(c.dataset, scope, c.params)
      c.queues.set(key, ranked)
    }
    return ranked
  }

  const toScope = (q: QueueScopeQuery): Scope => ({ operator: q.operator, field: q.field ?? '' })

  function meta(scope: Scope): QueueMeta {
    const { periods } = current().dataset
    return {
      operator: scope.operator,
      field: scope.field,
      period: periods.at(-1) ?? null,
      previousPeriod: previousPeriodOf(periods),
      periods,
    }
  }

  function toItem(r: RankedWell, rank: number, decisions: Map<string, Decision>): QueueItem {
    const w = r.well
    return {
      rank,
      wellId: r.id,
      wellOperatorName: w.operatorName,
      operator: w.operator,
      field: w.field,
      fields: w.fields,
      basin: w.basin,
      state: w.state,
      installation: w.installation,
      api: w.api,
      period: r.period,
      petroleum: r6(r.petroleum),
      water: r6(r.water),
      gas: r6(r.gas),
      hours: r.hours,
      uptime: r6(r.uptime),
      bsw: r6n(r.bsw),
      rate: r6n(r.rate),
      previous: r6n(r.previous),
      expected: r6n(r.expected),
      expectedRate: r6n(r.expectedRate),
      expectedSource: r.expectedSource,
      targetUptime: r6(r.targetUptime),
      dev: r6n(r.dev),
      rateLossBbl: r6(r.rateLossBbl),
      downtimeLossBbl: r6(r.downtimeLossBbl),
      lossBbl: r6(r.lossBbl),
      loss: r.loss,
      adjustedLoss: r.adjustedLoss,
      confianca: r.confianca,
      motivo_confianca: r.motivo_confianca,
      alert: r.state,
      status: statusOf(r, decisions),
      decision: decisions.get(r.id) ?? null,
      reasons: r.reasons,
    }
  }

  function matchesStatus(status: Status, decided: boolean, filter: QueueListQuery['status']) {
    if (filter === 'all') return true
    if (filter === 'priority') return status === 'Investigar' || status === 'Observar'
    if (filter === 'decided') return decided
    return status === filter
  }

  return {
    items(q: QueueScopeQuery): { meta: QueueMeta; data: QueueItem[] } {
      const scope = toScope(q)
      const decisions = decisionsRepo.map()
      return { meta: meta(scope), data: rankedFor(scope).map((r, i) => toItem(r, i + 1, decisions)) }
    },

    /** Página da fila, com filtros. A posição (rank) é sempre a da fila completa. */
    list(q: QueueListQuery): QueuePage {
      const scope = toScope(q)
      const ranked = rankedFor(scope)
      const decisions = decisionsRepo.map()
      const search = q.search ? normalize(q.search) : ''
      const matches: QueueItem[] = []
      ranked.forEach((r, i) => {
        if (q.filterField && r.well.field !== q.filterField) return
        if (search && !normalize(`${r.id} ${r.well.operatorName} ${r.well.field} ${r.well.installation}`).includes(search)) return
        if (!matchesStatus(statusOf(r, decisions), decisions.has(r.id), q.status)) return
        matches.push(toItem(r, i + 1, decisions))
      })
      if (q.sort) {
        // Sem valor (ex.: vs. esperado de poço novo) vai sempre para o fim; empate mantém a ordem da fila.
        const sign = q.dir === 'asc' ? 1 : -1
        const key = q.sort
        matches.sort((a, b) => {
          const x = a[key]
          const y = b[key]
          if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1
          return (x - y) * sign || a.rank - b.rank
        })
      }
      const start = (q.page - 1) * q.pageSize
      return {
        data: matches.slice(start, start + q.pageSize),
        meta: { ...meta(scope), ...pagination(matches.length, q.page, q.pageSize) },
      }
    },

    summary(q: QueueScopeQuery): QueueSummary {
      const scope = toScope(q)
      const ranked = rankedFor(scope)
      const decisions = decisionsRepo.map()
      const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>
      let investigateLoss = 0
      for (const r of ranked) {
        const s = statusOf(r, decisions)
        byStatus[s]++
        if (s === 'Investigar') investigateLoss += r.loss
      }
      const petroleum = totalOf(ranked, 'petroleum')
      const water = totalOf(ranked, 'water')
      return {
        ...meta(scope),
        totals: {
          wells: ranked.length,
          producing: ranked.filter((r) => r.petroleum > 0).length,
          petroleum: r6(petroleum),
          water: r6(water),
          gas: r6(totalOf(ranked, 'gas')),
          bsw: r6n(bswOf(petroleum, water)),
          loss: totalLoss(ranked),
          investigateLoss,
          decided: ranked.filter((r) => decisions.has(r.id)).length,
          alerts: ranked.length - byStatus['Pode esperar'] - byStatus['Sem referência'],
          byStatus,
        },
        fields: summarizeFields(ranked, decisions).map((f) => ({
          ...f,
          petroleum: r6(f.petroleum),
          water: r6(f.water),
          bsw: r6n(f.bsw),
          uptime: r6n(f.uptime),
          healthy: r6(f.healthy),
          series: f.series.map(r6),
        })),
        topLosses: ranked
          .map((r, i) => [r, i] as const)
          .filter(([r]) => r.loss > 0)
          .slice(0, TOP_LOSSES)
          .map(([r, i]) => toItem(r, i + 1, decisions)),
        firstWellId: ranked[0]?.id ?? null,
      }
    },

    /** Lista leve (código, campo e posição) de todos os poços da fila, para seletores. */
    wellOptions(q: QueueScopeQuery) {
      return { data: rankedFor(toScope(q)).map((r, i) => ({ wellId: r.id, field: r.well.field, rank: i + 1 })) }
    },

    detail(q: QueueScopeQuery, wellId: string): QueueWellDetail {
      const scope = toScope(q)
      const ranked = rankedFor(scope)
      const index = ranked.findIndex((r) => r.id.toLowerCase() === wellId.toLowerCase())
      if (index < 0) throw HttpError.notFound(`O poço ${wellId} não está na fila de ${scope.operator}${scope.field ? ' · ' + scope.field : ''}.`)
      const r = ranked[index]!
      return {
        ...toItem(r, index + 1, decisionsRepo.map()),
        contract: r.well.contract,
        stream: r.well.stream,
        installationType: r.well.installationType,
        ownFactor: r6n(r.ownFactor),
        curve: r.curve && {
          ...r.curve,
          qi: r6(r.curve.qi),
          factor: r6(r.curve.factor),
          decline: r6(r.curve.decline),
          points: r.curve.points.map((x) => ({ period: x.period, rate: r6(x.rate) })),
        },
        typical: r.typical && {
          ...r.typical,
          peakRate: r6(r.typical.peakRate),
          ratio: r6(r.typical.ratio),
          rate: r6(r.typical.rate),
          points: r.typical.points.map((x) => ({ period: x.period, rate: r6(x.rate) })),
        },
        age: r.age,
        peakPeriod: r.peakPeriod,
        fitRestart: r.fitRestart,
        series: r.series.map((s) => ({ ...s, petroleum: r6n(s.petroleum), water: r6n(s.water), uptime: r6n(s.uptime), rate: r6n(s.rate) })),
        peers: {
          ...r.peers,
          rateMin: r6n(r.peers.rateMin),
          rateMax: r6n(r.peers.rateMax),
          baseRate: r6n(r.peers.baseRate),
          rate: r6n(r.peers.rate),
          petroleum: r6n(r.peers.petroleum),
          bsw: r6n(r.peers.bsw),
          uptime: r6n(r.peers.uptime),
          factor: r6n(r.peers.factor),
        },
        queueSize: ranked.length,
      }
    },

    /** Poços parecidos com um poço (de qualquer operadora), pela mesma definição da fila (RN-51). */
    neighbors(wellId: string, page: number, pageSize: number): NeighborsResponse {
      const { dataset, params } = current()
      const well = dataset.wells.find((w) => w.id.toLowerCase() === wellId.toLowerCase())
      const period = dataset.periods.at(-1)
      if (!well || !period) throw HttpError.notFound(`Poço ${wellId} não encontrado.`)
      const previous = previousPeriodOf(dataset.periods)
      const similar = similarPeers(dataset, well, params)
      const peers = similar.wells
      const start = (page - 1) * pageSize
      return {
        wellId: well.id,
        operator: well.operator,
        basin: well.basin,
        period,
        previousPeriod: previous,
        criterion: similar.criterion,
        baseRate: r6n(similar.baseRate),
        rateMin: r6n(similar.rateMin),
        rateMax: r6n(similar.rateMax),
        operators: summarizeOperators(dataset, well.basin).map((o) => ({
          ...o,
          petroleum: r6(o.petroleum),
          perWell: r6n(o.perWell),
          bsw: r6n(o.bsw),
          uptime: r6n(o.uptime),
        })),
        peers: {
          data: peers.slice(start, start + pageSize).map(({ well: p, baseRate }) => {
            const m = p.months[period]
            const oil = m?.petroleum ?? 0
            const before = previous ? (p.months[previous]?.petroleum ?? 0) : 0
            return {
              wellId: p.id,
              operator: p.operator,
              field: p.field,
              petroleum: r6(oil),
              bsw: r6n(m ? bswOf(m.petroleum, m.water) : null),
              uptime: r6(m ? uptimeOf(m.hours, period) : 0),
              rate: r6n(rateOf(m, period)?.rate ?? null),
              baseRate: r6(baseRate),
              change: before > 0 ? r6(oil / before - 1) : null,
            }
          }),
          meta: pagination(peers.length, page, pageSize),
        },
      }
    },

    /**
     * Compara a fila com os parâmetros salvos e com um conjunto em teste, sem gravar nada.
     * Conta pelo alerta calculado (as decisões não dependem dos parâmetros).
     */
    simulate(q: QueueScopeQuery, draft: EngineParams): { current: QueueImpact; preview: QueueImpact } {
      const scope = toScope(q)
      return { current: impactOf(rankedFor(scope)), preview: impactOf(analyze(current().dataset, scope, draft)) }
    },

    fields(operator: string) {
      return { data: fieldsOf(current().dataset, operator) }
    },

    exportCsv(q: QueueScopeQuery): { fileName: string; content: string } {
      const scope = toScope(q)
      const decisions = decisionsRepo.map()
      const items = rankedFor(scope).map((r, i) => toItem(r, i + 1, decisions))
      const slug = (scope.operator + (scope.field ? '-' + scope.field : ''))
        .normalize('NFKD')
        .replace(/[^\w]+/g, '-')
        .toLowerCase()
      return { fileName: `ruma-fila-${slug}-${meta(scope).period ?? 'vazia'}.csv`, content: queueCsv(items) }
    },
  }
}

export type QueueService = ReturnType<typeof createQueueService>
