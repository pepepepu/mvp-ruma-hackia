import { daysIn } from './format'
import type { AlertState, AnpBase, AnpWell, Decisions, PeerStats, RankedWell, Reason, SeriesPoint, Settings, Status } from './types'

export const BARREL_BRL = 517
export const INVESTIGATE_THRESHOLD = -0.1
export const OBSERVE_THRESHOLD = -0.035
export const UPTIME_INVESTIGATE = 0.5
export const UPTIME_GAP = 0.2
export const UPTIME_TARGET = 0.95
export const DOWNTIME_CAP = 3
export const WATER_MARGIN = 0.15
export const MIN_PEERS = 3

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function median(values: number[]): number | null {
  if (!values.length) return null
  const s = [...values].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

export const uptimeOf = (hours: number, period: string) => clamp(hours / (daysIn(period) * 24), 0, 1)
export const bswOf = (petroleum: number, water: number) => (petroleum + water > 0 ? water / (petroleum + water) : null)

export const isProducer = (w: AnpWell) => Object.values(w.months).some((m) => m.petroleum > 0)

function peerStats(peers: AnpWell[], period: string, previous: string | null): PeerStats {
  const active = peers.filter((w) => (w.months[period]?.petroleum ?? 0) > 0)
  const factors = previous
    ? peers
        .map((w) => [w.months[previous]?.petroleum ?? 0, w.months[period]?.petroleum ?? 0])
        .filter(([a, b]) => a > 0 && b > 0)
        .map(([a, b]) => b / a)
    : []
  return {
    count: peers.length,
    operators: new Set(peers.map((w) => w.operator)).size,
    petroleum: median(active.map((w) => w.months[period].petroleum)),
    bsw: median(active.map((w) => bswOf(w.months[period].petroleum, w.months[period].water)).filter((v): v is number => v !== null)),
    uptime: median(active.map((w) => uptimeOf(w.months[period].hours, period))),
    factor: factors.length >= MIN_PEERS ? clamp(median(factors)!, 0.7, 1.3) : null,
  }
}

export function analyze(base: AnpBase, settings: Settings): RankedWell[] {
  const period = base.periods.at(-1)
  if (!period) return []
  const previous = base.periods.length > 1 ? base.periods.at(-2)! : null
  const producers = base.wells.filter(isProducer)
  const own = producers.filter((w) => w.operator === settings.operator && (!settings.field || w.fields.includes(settings.field)))

  const peerCache = new Map<string, PeerStats>()
  const peersFor = (w: AnpWell) => {
    const key = w.basin + '|' + w.operator
    let stats = peerCache.get(key)
    if (!stats) {
      let peers = producers.filter((p) => p.basin === w.basin && p.operator !== w.operator)
      if (peers.length < MIN_PEERS) peers = producers.filter((p) => p.state === w.state && p.operator !== w.operator)
      stats = peerStats(peers, period, previous)
      peerCache.set(key, stats)
    }
    return stats
  }

  return own
    .map((w): RankedWell => {
      const m = w.months[period]
      const petroleum = m?.petroleum ?? 0
      const water = m?.water ?? 0
      const hours = m?.hours ?? 0
      const uptime = uptimeOf(hours, period)
      const bsw = bswOf(petroleum, water)
      const peers = peersFor(w)
      const series: SeriesPoint[] = base.periods.map((p) => {
        const r = w.months[p]
        return { period: p, petroleum: r ? r.petroleum : null, water: r ? r.water : null, uptime: r ? uptimeOf(r.hours, p) : null }
      })
      const prev = previous ? (w.months[previous]?.petroleum ?? 0) : null

      let ownFactor: number | null = null
      const history = series.slice(0, -1).filter((s) => (s.petroleum ?? 0) > 0)
      if (history.length >= 2) {
        const span = history.slice(-6)
        const steps = base.periods.indexOf(span.at(-1)!.period) - base.periods.indexOf(span[0].period)
        if (steps > 0) ownFactor = clamp(Math.pow(span.at(-1)!.petroleum! / span[0].petroleum!, 1 / steps), 0.85, 1.1)
      }

      let expected: number | null = null
      if (prev && prev > 0) {
        const factors = [ownFactor, peers.factor].filter((f): f is number => f !== null)
        expected = prev * (factors.length ? factors.reduce((a, b) => a + b, 0) / factors.length : 1)
      }

      const dev = expected ? petroleum / expected - 1 : null
      const target = clamp(peers.uptime ?? UPTIME_TARGET, UPTIME_INVESTIGATE, 1)
      const downtimeLoss = hours > 0 && uptime < target ? Math.min(petroleum * (target / uptime - 1), petroleum * DOWNTIME_CAP) : 0
      const lowUptime = hours > 0 && uptime < target - UPTIME_GAP
      const lossBbl = expected !== null ? Math.max(0, expected - petroleum) : downtimeLoss
      const reasons: Reason[] = []
      const stopped = petroleum === 0 && (prev ?? 0) > 0

      if (stopped) reasons.push({ kind: 'stopped', tone: 'amber', text: `Parou de produzir. No mês anterior eram ${fmt1(prev!)} bbl/dia.` })
      else if (hours === 0 && petroleum === 0) reasons.push({ kind: 'stopped', tone: 'neutral', text: 'Sem produção registrada no mês.' })
      if (!stopped && lowUptime)
        reasons.push({
          kind: 'downtime',
          tone: uptime < UPTIME_INVESTIGATE ? 'amber' : 'primary',
          text: `Produziu ${Math.round(hours)} h no mês (${Math.round(uptime * 100)}% do tempo)` +
            (peers.uptime !== null ? `; os vizinhos da bacia operaram ${Math.round(peers.uptime * 100)}%.` : '.'),
        })
      if (dev !== null && dev <= OBSERVE_THRESHOLD && !stopped)
        reasons.push({
          kind: 'drop',
          tone: dev <= INVESTIGATE_THRESHOLD ? 'amber' : 'primary',
          text: `Produção ${fmt1(Math.abs(dev) * 100)}% abaixo do esperado (${fmt1(expected!)} bbl/dia esperados, ${fmt1(petroleum)} reais).`,
        })
      if (bsw !== null && peers.bsw !== null && bsw - peers.bsw >= WATER_MARGIN)
        reasons.push({ kind: 'water', tone: 'primary', text: `Água em ${Math.round(bsw * 100)}% do fluido (BSW); a mediana dos vizinhos é ${Math.round(peers.bsw * 100)}%.` })
      if (ownFactor !== null && ownFactor < 0.97)
        reasons.push({ kind: 'trend', tone: 'neutral', text: `Tendência própria de queda de ${fmt1((1 - ownFactor) * 100)}% ao mês.` })

      const state: AlertState =
        stopped || (dev !== null && dev <= INVESTIGATE_THRESHOLD) || (lowUptime && uptime < UPTIME_INVESTIGATE && lossBbl > 0)
          ? 'Investigar'
          : (dev !== null && dev <= OBSERVE_THRESHOLD) || lowUptime
            ? 'Observar'
            : 'Pode esperar'

      return {
        well: w,
        id: w.id,
        period,
        petroleum,
        water,
        gas: m?.gasTotal ?? 0,
        hours,
        uptime,
        bsw,
        previous: prev,
        expected,
        ownFactor,
        dev,
        lossBbl,
        loss: Math.round(lossBbl * 30 * BARREL_BRL),
        state,
        reasons,
        series,
        peers,
      }
    })
    .sort((a, b) => b.loss - a.loss || rank(a.state) - rank(b.state) || b.petroleum - a.petroleum || a.id.localeCompare(b.id))
}

const fmt1 = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
const rank = (s: AlertState) => (s === 'Investigar' ? 0 : s === 'Observar' ? 1 : 2)

export const statusOf = (r: RankedWell, decisions: Decisions): Status =>
  Object.hasOwn(decisions, r.id) ? decisions[r.id].status : r.state

export const totalLoss = (list: RankedWell[]) => list.reduce((a, r) => a + r.loss, 0)
export const totalOf = (list: RankedWell[], key: 'petroleum' | 'water' | 'gas') => list.reduce((a, r) => a + r[key], 0)

export interface FieldSummary {
  field: string
  wells: number
  producing: number
  petroleum: number
  water: number
  bsw: number | null
  uptime: number | null
  investigate: number
  healthy: number
  loss: number
  series: number[]
}

export function summarizeFields(ranked: RankedWell[], decisions: Decisions): FieldSummary[] {
  const groups = new Map<string, RankedWell[]>()
  for (const r of ranked) groups.set(r.well.field, [...(groups.get(r.well.field) ?? []), r])
  return [...groups.entries()]
    .map(([field, list]) => {
      const petroleum = totalOf(list, 'petroleum')
      const water = totalOf(list, 'water')
      const producing = list.filter((r) => r.petroleum > 0)
      return {
        field,
        wells: list.length,
        producing: producing.length,
        petroleum,
        water,
        bsw: bswOf(petroleum, water),
        uptime: median(producing.map((r) => r.uptime)),
        investigate: list.filter((r) => statusOf(r, decisions) === 'Investigar').length,
        healthy: list.filter((r) => r.state === 'Pode esperar').length / list.length,
        loss: totalLoss(list),
        series: list[0].series.map((_, i) => list.reduce((a, r) => a + (r.series[i].petroleum ?? 0), 0)),
      }
    })
    .sort((a, b) => b.petroleum - a.petroleum)
}

export interface OperatorSummary {
  operator: string
  wells: number
  petroleum: number
  perWell: number | null
  bsw: number | null
  uptime: number | null
}

export function summarizeOperators(base: AnpBase, basin: string): OperatorSummary[] {
  const period = base.periods.at(-1)
  if (!period) return []
  const groups = new Map<string, AnpWell[]>()
  for (const w of base.wells) if (w.basin === basin && (w.months[period]?.petroleum ?? 0) > 0) groups.set(w.operator, [...(groups.get(w.operator) ?? []), w])
  return [...groups.entries()]
    .map(([operator, wells]) => {
      const ms = wells.map((w) => w.months[period])
      const petroleum = ms.reduce((a, m) => a + m.petroleum, 0)
      return {
        operator,
        wells: wells.length,
        petroleum,
        perWell: median(ms.map((m) => m.petroleum)),
        bsw: median(ms.map((m) => bswOf(m.petroleum, m.water)!).filter((v) => v !== null)),
        uptime: median(ms.map((m) => uptimeOf(m.hours, period))),
      }
    })
    .sort((a, b) => b.petroleum - a.petroleum)
}

export function basinPeers(base: AnpBase, w: AnpWell): AnpWell[] {
  const period = base.periods.at(-1)!
  return base.wells
    .filter((p) => p.basin === w.basin && p.operator !== w.operator && (p.months[period]?.petroleum ?? 0) > 0)
    .sort((a, b) => Math.abs(a.months[period].petroleum - (w.months[period]?.petroleum ?? 0)) - Math.abs(b.months[period].petroleum - (w.months[period]?.petroleum ?? 0)))
}
