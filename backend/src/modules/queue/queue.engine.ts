/**
 * Motor da fila de investigação: funções puras, sem banco e sem HTTP.
 *
 * Fórmulas portadas do frontend original. Os limites não ficam mais fixos aqui: chegam em `EngineParams`,
 * montado a partir dos parâmetros editáveis (modules/parameters). Regras explicadas em
 * docs/regras-de-negocio.md, seções 7 e 10.
 */
import { bswOf, uptimeOf } from '../production/production.metrics.ts'

/** Parâmetros já nas unidades do cálculo (frações, fatores). Montado por toEngineParams. */
export interface EngineParams {
  /** R$ por barril. */
  barrelPrice: number
  /** Dias por mês na perda mensal. */
  lossDays: number
  /** Desvio a partir do qual o poço vai para Investigar (negativo: −0,1 = 10% abaixo). */
  investigateThreshold: number
  /** Desvio a partir do qual o poço vai para Observar (negativo). */
  observeThreshold: number
  /** Fração do mês abaixo da qual, com perda e distância da bacia, o poço vai para Investigar. Piso da meta. */
  uptimeInvestigate: number
  /** Distância (fração) abaixo da meta de operação para entrar em alerta. */
  uptimeGap: number
  /** Meta de operação quando não há vizinhos. */
  uptimeTarget: number
  /** Teto da perda por tempo parado, em múltiplos da produção. */
  downtimeCap: number
  /** Margem de BSW (fração) acima da mediana dos vizinhos para o motivo "água". */
  waterMargin: number
  /** Mínimo de vizinhos na bacia (senão, estado) e de pares para a variação dos vizinhos. */
  minPeers: number
  peerFactorMin: number
  peerFactorMax: number
  ownFactorMin: number
  ownFactorMax: number
  /** Meses com produção usados na tendência própria. */
  trendWindow: number
  /** Tendência própria abaixo deste fator gera o motivo "tendência" (0,97 = queda de 3% ao mês). */
  trendAlertFactor: number
}

export interface MonthRecord {
  petroleum: number
  water: number
  gasTotal: number
  hours: number
}

/** Um poço com todos os meses do banco. Cadastro do mês mais recente em que aparece. */
export interface AnpWell {
  id: string
  operatorName: string
  state: string
  basin: string
  field: string
  fields: string[]
  operator: string
  contract: string
  installation: string
  installationType: string
  stream: string
  api: number | null
  months: Record<string, MonthRecord>
}

export interface Dataset {
  wells: AnpWell[]
  /** Meses do banco, em ordem. O último é o mês da fila. */
  periods: string[]
}

export interface Scope {
  operator: string
  field: string
}

export type AlertState = 'Investigar' | 'Observar' | 'Pode esperar'
export type DecisionStatus = 'Visita marcada' | 'Visitado' | 'Descartado'
export type Status = AlertState | DecisionStatus

export const ALERT_STATES: AlertState[] = ['Investigar', 'Observar', 'Pode esperar']
export const DECISION_STATUSES: DecisionStatus[] = ['Visita marcada', 'Visitado', 'Descartado']
export const STATUSES: Status[] = [...ALERT_STATES, ...DECISION_STATUSES]

export type ReasonKind = 'stopped' | 'downtime' | 'drop' | 'water' | 'trend'

export interface Reason {
  kind: ReasonKind
  tone: 'amber' | 'primary' | 'neutral'
  text: string
}

export interface SeriesPoint {
  period: string
  petroleum: number | null
  water: number | null
  uptime: number | null
}

export interface PeerStats {
  count: number
  operators: number
  petroleum: number | null
  bsw: number | null
  uptime: number | null
  factor: number | null
}

export interface RankedWell {
  well: AnpWell
  id: string
  period: string
  petroleum: number
  water: number
  gas: number
  hours: number
  uptime: number
  bsw: number | null
  previous: number | null
  expected: number | null
  ownFactor: number | null
  dev: number | null
  lossBbl: number
  loss: number
  state: AlertState
  reasons: Reason[]
  series: SeriesPoint[]
  peers: PeerStats
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const fmt1 = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
const rank = (s: AlertState) => (s === 'Investigar' ? 0 : s === 'Observar' ? 1 : 2)

export function median(values: number[]): number | null {
  if (!values.length) return null
  const s = [...values].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2
}

/** Poço que produziu petróleo em algum mês do banco. Só esses entram na fila e como vizinhos. */
export const isProducer = (w: AnpWell) => Object.values(w.months).some((m) => m.petroleum > 0)

function peerStats(peers: AnpWell[], period: string, previous: string | null, p: EngineParams): PeerStats {
  const active = peers.filter((w) => (w.months[period]?.petroleum ?? 0) > 0)
  const factors = previous
    ? peers
        .map((w) => [w.months[previous]?.petroleum ?? 0, w.months[period]?.petroleum ?? 0] as const)
        .filter(([a, b]) => a > 0 && b > 0)
        .map(([a, b]) => b / a)
    : []
  return {
    count: peers.length,
    operators: new Set(peers.map((w) => w.operator)).size,
    petroleum: median(active.map((w) => w.months[period]!.petroleum)),
    bsw: median(active.map((w) => bswOf(w.months[period]!.petroleum, w.months[period]!.water)).filter((v): v is number => v !== null)),
    uptime: median(active.map((w) => uptimeOf(w.months[period]!.hours, period))),
    factor: factors.length >= p.minPeers ? clamp(median(factors)!, p.peerFactorMin, p.peerFactorMax) : null,
  }
}

/** Calcula a fila de uma operadora (e, opcionalmente, de um campo), já ordenada. */
export function analyze(base: Dataset, scope: Scope, p: EngineParams): RankedWell[] {
  const period = base.periods.at(-1)
  if (!period) return []
  const previous = base.periods.length > 1 ? base.periods.at(-2)! : null
  const producers = base.wells.filter(isProducer)
  const own = producers.filter((w) => w.operator === scope.operator && (!scope.field || w.fields.includes(scope.field)))

  const peerCache = new Map<string, PeerStats>()
  const peersFor = (w: AnpWell) => {
    const key = w.basin + '|' + w.operator
    let stats = peerCache.get(key)
    if (!stats) {
      let peers = producers.filter((p) => p.basin === w.basin && p.operator !== w.operator)
      if (peers.length < p.minPeers) peers = producers.filter((p) => p.state === w.state && p.operator !== w.operator)
      stats = peerStats(peers, period, previous, p)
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
      const series: SeriesPoint[] = base.periods.map((per) => {
        const r = w.months[per]
        return { period: per, petroleum: r ? r.petroleum : null, water: r ? r.water : null, uptime: r ? uptimeOf(r.hours, per) : null }
      })
      const prev = previous ? (w.months[previous]?.petroleum ?? 0) : null

      let ownFactor: number | null = null
      const history = series.slice(0, -1).filter((s) => (s.petroleum ?? 0) > 0)
      if (history.length >= 2) {
        const span = history.slice(-p.trendWindow)
        const steps = base.periods.indexOf(span.at(-1)!.period) - base.periods.indexOf(span[0]!.period)
        if (steps > 0) ownFactor = clamp(Math.pow(span.at(-1)!.petroleum! / span[0]!.petroleum!, 1 / steps), p.ownFactorMin, p.ownFactorMax)
      }

      let expected: number | null = null
      if (prev && prev > 0) {
        const factors = [ownFactor, peers.factor].filter((f): f is number => f !== null)
        expected = prev * (factors.length ? factors.reduce((a, b) => a + b, 0) / factors.length : 1)
      }

      const dev = expected ? petroleum / expected - 1 : null
      const target = clamp(peers.uptime ?? p.uptimeTarget, p.uptimeInvestigate, 1)
      const downtimeLoss = hours > 0 && uptime < target ? Math.min(petroleum * (target / uptime - 1), petroleum * p.downtimeCap) : 0
      const lowUptime = hours > 0 && uptime < target - p.uptimeGap
      const lossBbl = expected !== null ? Math.max(0, expected - petroleum) : downtimeLoss
      const reasons: Reason[] = []
      const stopped = petroleum === 0 && (prev ?? 0) > 0

      if (stopped) reasons.push({ kind: 'stopped', tone: 'amber', text: `Parou de produzir. No mês anterior eram ${fmt1(prev!)} bbl/dia.` })
      else if (hours === 0 && petroleum === 0) reasons.push({ kind: 'stopped', tone: 'neutral', text: 'Sem produção registrada no mês.' })
      if (!stopped && lowUptime)
        reasons.push({
          kind: 'downtime',
          tone: uptime < p.uptimeInvestigate ? 'amber' : 'primary',
          text:
            `Produziu ${Math.round(hours)} h no mês (${Math.round(uptime * 100)}% do tempo)` +
            (peers.uptime !== null ? `; os vizinhos da bacia operaram ${Math.round(peers.uptime * 100)}%.` : '.'),
        })
      if (dev !== null && dev <= p.observeThreshold && !stopped)
        reasons.push({
          kind: 'drop',
          tone: dev <= p.investigateThreshold ? 'amber' : 'primary',
          text: `Produção ${fmt1(Math.abs(dev) * 100)}% abaixo do esperado (${fmt1(expected!)} bbl/dia esperados, ${fmt1(petroleum)} reais).`,
        })
      if (bsw !== null && peers.bsw !== null && bsw - peers.bsw >= p.waterMargin)
        reasons.push({ kind: 'water', tone: 'primary', text: `Água em ${Math.round(bsw * 100)}% do fluido (BSW); a mediana dos vizinhos é ${Math.round(peers.bsw * 100)}%.` })
      if (ownFactor !== null && ownFactor < p.trendAlertFactor)
        reasons.push({ kind: 'trend', tone: 'neutral', text: `Tendência própria de queda de ${fmt1((1 - ownFactor) * 100)}% ao mês.` })

      const state: AlertState =
        stopped || (dev !== null && dev <= p.investigateThreshold) || (lowUptime && uptime < p.uptimeInvestigate && lossBbl > 0)
          ? 'Investigar'
          : (dev !== null && dev <= p.observeThreshold) || lowUptime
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
        loss: Math.round(lossBbl * p.lossDays * p.barrelPrice),
        state,
        reasons,
        series,
        peers,
      }
    })
    .sort((a, b) => b.loss - a.loss || rank(a.state) - rank(b.state) || b.petroleum - a.petroleum || a.id.localeCompare(b.id))
}

export interface DecisionLike {
  status: DecisionStatus
}

/** Situação exibida: a decisão registrada, se houver; senão, o alerta calculado. */
export const statusOf = (r: RankedWell, decisions: ReadonlyMap<string, DecisionLike>): Status => decisions.get(r.id)?.status ?? r.state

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

export function summarizeFields(ranked: RankedWell[], decisions: ReadonlyMap<string, DecisionLike>): FieldSummary[] {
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
        series: list[0]!.series.map((_, i) => list.reduce((a, r) => a + (r.series[i]!.petroleum ?? 0), 0)),
      }
    })
    .sort((a, b) => b.petroleum - a.petroleum)
}

export interface BasinOperatorSummary {
  operator: string
  wells: number
  petroleum: number
  perWell: number | null
  bsw: number | null
  uptime: number | null
}

/** Operadoras de uma bacia no mês da fila, com medianas por poço. Só poços com petróleo > 0. */
export function summarizeOperators(base: Dataset, basin: string): BasinOperatorSummary[] {
  const period = base.periods.at(-1)
  if (!period) return []
  const groups = new Map<string, AnpWell[]>()
  for (const w of base.wells)
    if (w.basin === basin && (w.months[period]?.petroleum ?? 0) > 0) groups.set(w.operator, [...(groups.get(w.operator) ?? []), w])
  return [...groups.entries()]
    .map(([operator, wells]) => {
      const ms = wells.map((w) => w.months[period]!)
      return {
        operator,
        wells: wells.length,
        petroleum: ms.reduce((a, m) => a + m.petroleum, 0),
        perWell: median(ms.map((m) => m.petroleum)),
        bsw: median(ms.map((m) => bswOf(m.petroleum, m.water)).filter((v): v is number => v !== null)),
        uptime: median(ms.map((m) => uptimeOf(m.hours, period))),
      }
    })
    .sort((a, b) => b.petroleum - a.petroleum)
}

/** Poços de outras operadoras na mesma bacia, produzindo no mês, do mais parecido em produção ao menos. */
export function basinPeers(base: Dataset, w: AnpWell): AnpWell[] {
  const period = base.periods.at(-1)!
  const own = w.months[period]?.petroleum ?? 0
  return base.wells
    .filter((p) => p.basin === w.basin && p.operator !== w.operator && (p.months[period]?.petroleum ?? 0) > 0)
    .sort((a, b) => Math.abs(a.months[period]!.petroleum - own) - Math.abs(b.months[period]!.petroleum - own))
}

/** Campos da operadora (campo principal de cada poço), em ordem alfabética. */
export function fieldsOf(base: Dataset, operator: string): string[] {
  return [...new Set(base.wells.filter((w) => w.operator === operator).map((w) => w.field))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
}
