/**
 * Motor da fila de investigação: funções puras, sem banco e sem HTTP.
 *
 * Toda comparação usa a produção normalizada pelo tempo produzido (bbl por dia produzido). O esperado vem de
 * uma curva de declínio exponencial explícita do próprio poço, a referência de operação e de água vem de
 * "poços parecidos" (definição em createPeerIndex) e a fila é ordenada pelo R$ em risco.
 * Os limites chegam em `EngineParams`, montado a partir dos parâmetros editáveis (modules/parameters).
 * Regras explicadas em docs/regras-de-negocio.md, seções 7 e 10.
 */
import { bswOf, uptimeOf } from '../production/production.metrics.ts'

/** Parâmetros já nas unidades do cálculo (frações, fatores). Montado por toEngineParams. */
export interface EngineParams {
  /** R$ por barril. */
  barrelPrice: number
  /** Dias por mês na perda mensal. */
  lossDays: number
  /** Desvio da vazão a partir do qual o poço vai para Investigar (negativo: −0,1 = 10% abaixo). */
  investigateThreshold: number
  /** Desvio da vazão a partir do qual o poço vai para Observar (negativo). */
  observeThreshold: number
  /** Fração do mês abaixo da qual, com perda e distância dos parecidos, o poço vai para Investigar. Piso da meta. */
  uptimeInvestigate: number
  /** Distância (fração) abaixo da meta de operação para entrar em alerta. */
  uptimeGap: number
  /** Meta de operação quando não há poços parecidos. */
  uptimeTarget: number
  /** Teto da perda por tempo parado sem histórico, em múltiplos da produção. */
  downtimeCap: number
  /** Margem de BSW (fração) acima da mediana dos parecidos para o motivo "água". */
  waterMargin: number
  /** Mínimo de poços parecidos antes de alargar o critério, e de pares para a variação dos parecidos. */
  minPeers: number
  peerFactorMin: number
  peerFactorMax: number
  /** Limites do fator mensal da curva de declínio (0,85 = queda de 15% ao mês). */
  ownFactorMin: number
  ownFactorMax: number
  /** Meses válidos mais recentes usados no ajuste da curva de declínio. */
  trendWindow: number
  /** Mínimo de meses válidos para ajustar a curva. */
  curveMinMonths: number
  /** Fração do mês abaixo da qual a vazão por dia produzido não é confiável: o mês fica fora da curva e sem desvio. */
  rateMinUptime: number
  /** Faixa do poço parecido: vazão base entre a do poço ÷ similarBand e × similarBand. */
  similarBand: number
  /** Curva com fator abaixo deste gera o motivo "declínio" (0,97 = queda de 3% ao mês). */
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
  /** Vazão por dia produzido (petróleo ÷ fração do mês operada); null sem produção. */
  rate: number | null
}

/** Curva de declínio exponencial (Arps, b = 0) ajustada na vazão por dia produzido: q(t) = qi × fator^t. */
export interface DeclineCurve {
  model: 'exponential'
  /** Vazão da curva (bbl por dia produzido) no primeiro mês do ajuste. */
  qi: number
  /** Fator mensal: vazão de um mês ÷ a do anterior (0,95 = queda de 5% ao mês). */
  factor: number
  /** Declínio mensal = 1 − fator. */
  decline: number
  /** O ajuste deu um fator fora dos limites (ownFactorMin/Max) e ele foi limitado. */
  clamped: boolean
  /** Meses usados no ajuste: o primeiro, o último e quantos. */
  from: string
  to: string
  months: number
  /** Vazão da curva em cada mês, do primeiro mês do ajuste até o mês da fila (o último ponto é a previsão). */
  points: { period: string; rate: number }[]
}

/**
 * De onde vem a vazão esperada:
 * - curve: curva de declínio do próprio poço;
 * - previous: último mês válido × variação dos poços parecidos (histórico curto demais para a curva);
 * - current: sem produção no mês anterior; a própria vazão do mês, que só mede as horas paradas.
 */
export type ExpectedSource = 'curve' | 'previous' | 'current'

/**
 * Como os poços parecidos foram escolhidos, do mais estrito ao mais largo:
 * mesma bacia e faixa de vazão; mesma bacia; mesmo estado e faixa; mesmo estado.
 */
export type PeerCriterion = 'basin-band' | 'basin' | 'state-band' | 'state'

export interface PeerStats {
  criterion: PeerCriterion | null
  /** Faixa de vazão base usada (bbl por dia produzido); null quando o critério não usa faixa. */
  rateMin: number | null
  rateMax: number | null
  /** Vazão base do poço, usada para achar os parecidos. */
  baseRate: number | null
  count: number
  operators: number
  /** Medianas no mês da fila, entre os parecidos que produziram nele. */
  petroleum: number | null
  rate: number | null
  bsw: number | null
  uptime: number | null
  /** Variação mediana da vazão por dia produzido (mês ÷ anterior), limitada; null com poucos pares. */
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
  /** Vazão por dia produzido no mês da fila. */
  rate: number | null
  previous: number | null
  /** Petróleo esperado no mês (média diária do mês) = real + perda; null sem base de comparação. */
  expected: number | null
  /** Vazão por dia produzido esperada. */
  expectedRate: number | null
  expectedSource: ExpectedSource | null
  /** Fração do mês que o poço deveria operar (mediana dos parecidos, limitada). */
  targetUptime: number
  curve: DeclineCurve | null
  ownFactor: number | null
  /** Desvio da vazão por dia produzido frente à esperada. */
  dev: number | null
  rateLossBbl: number
  downtimeLossBbl: number
  lossBbl: number
  /** R$ em risco no mês. */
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

/** Poço que produziu petróleo em algum mês do banco. Só esses entram na fila. */
export const isProducer = (w: AnpWell) => Object.values(w.months).some((m) => m.petroleum > 0)

/**
 * Produção normalizada pelo tempo produzido: petróleo (média do mês) ÷ fração do mês operada = bbl por dia produzido.
 * Sem horas informadas (raro: 2 a 8 poços por mês), considera o mês inteiro. Sem produção, null.
 */
export function rateOf(m: MonthRecord | undefined, period: string): { rate: number; uptime: number } | null {
  if (!m || m.petroleum <= 0) return null
  const uptime = m.hours > 0 ? uptimeOf(m.hours, period) : 1
  return { rate: m.petroleum / uptime, uptime }
}

/** Número do mês no calendário (2026-10 → 24322): a distância entre dois meses vem daqui, e não da posição na lista. */
export const monthNumber = (period: string) => Number(period.slice(0, 4)) * 12 + Number(period.slice(5, 7))

/**
 * Mês anterior ao da fila: só existe se for o mês de calendário imediatamente anterior.
 * Com um buraco no banco (ex.: out/2026 e depois jan/2027), não há mês anterior: comparar com ele
 * trataria 3 meses como 1 e superestimaria o declínio.
 */
export function previousPeriodOf(periods: string[]): string | null {
  const last = periods.at(-1)
  const before = periods.at(-2)
  return last && before && monthNumber(last) - monthNumber(before) === 1 ? before : null
}

interface RatePoint {
  /** Posição do mês em `periods`. */
  index: number
  /** Mês de calendário (monthNumber). */
  t: number
  rate: number
}

/** Meses com vazão confiável (produziu e operou ao menos rateMinUptime do mês) antes do índice `end`. */
function validRates(w: AnpWell, periods: string[], end: number, p: EngineParams): RatePoint[] {
  const out: RatePoint[] = []
  for (let i = 0; i < end; i++) {
    const r = rateOf(w.months[periods[i]!], periods[i]!)
    if (r && r.uptime >= p.rateMinUptime) out.push({ index: i, t: monthNumber(periods[i]!), rate: r.rate })
  }
  return out
}

/**
 * Ajusta a curva de declínio exponencial por mínimos quadrados em ln(vazão) × mês, nos últimos `trendWindow`
 * meses válidos. O fator é limitado a [ownFactorMin, ownFactorMax]; se for limitado, o intercepto é refeito
 * com o fator limitado, para a curva continuar passando pelo meio dos pontos.
 */
export function fitDeclineCurve(history: RatePoint[], periods: string[], target: number, p: EngineParams): DeclineCurve | null {
  const pts = history.slice(-p.trendWindow)
  // Um mínimo maior que a janela nunca seria atingido: vale o menor dos dois.
  if (pts.length < Math.max(2, Math.min(p.curveMinMonths, p.trendWindow))) return null
  const n = pts.length
  const tm = pts.reduce((a, q) => a + q.t, 0) / n
  const ym = pts.reduce((a, q) => a + Math.log(q.rate), 0) / n
  let sxy = 0
  let sxx = 0
  for (const q of pts) {
    sxy += (q.t - tm) * (Math.log(q.rate) - ym)
    sxx += (q.t - tm) ** 2
  }
  if (sxx === 0) return null
  const raw = Math.exp(sxy / sxx)
  const factor = clamp(raw, p.ownFactorMin, p.ownFactorMax)
  const slope = Math.log(factor)
  const intercept = ym - slope * tm
  const at = (t: number) => Math.exp(intercept + slope * t)
  const first = pts[0]!.index
  const points = []
  for (let i = first; i <= target; i++) points.push({ period: periods[i]!, rate: at(monthNumber(periods[i]!)) })
  return {
    model: 'exponential',
    qi: at(pts[0]!.t),
    factor,
    decline: 1 - factor,
    clamped: factor !== raw,
    from: periods[first]!,
    to: periods[pts.at(-1)!.index]!,
    months: n,
    points,
  }
}

interface Candidate {
  well: AnpWell
  base: number
  /** Métricas do mês da fila, calculadas uma vez (null quando não se aplicam). */
  petroleum: number | null
  rate: number | null
  bsw: number | null
  uptime: number | null
  factor: number | null
}

/**
 * Índice de poços parecidos. Definição (RN-51):
 * poço parecido = de OUTRA operadora, da MESMA BACIA, que produziu no mês da fila ou no anterior, e cuja
 * VAZÃO BASE (bbl por dia produzido no último mês válido antes do mês da fila) está entre a do poço ÷ similarBand
 * e × similarBand. Com menos de minPeers poços na bacia, vale o estado; com menos de minPeers na faixa,
 * vale a bacia (ou o estado) inteira.
 */
export function createPeerIndex(base: Dataset, p: EngineParams) {
  const q = base.periods.length - 1
  const period = base.periods[q]!
  const previous = previousPeriodOf(base.periods)
  const baseRates = new Map<AnpWell, number | null>()

  /** Vazão base: último mês válido antes do mês da fila; sem ele, o próprio mês da fila. */
  function baseRateOf(w: AnpWell): number | null {
    if (baseRates.has(w)) return baseRates.get(w)!
    let value: number | null = null
    for (let i = q - 1; i >= 0 && value === null; i--) {
      const r = rateOf(w.months[base.periods[i]!], base.periods[i]!)
      if (r && r.uptime >= p.rateMinUptime) value = r.rate
    }
    value ??= rateOf(w.months[period], period)?.rate ?? null
    baseRates.set(w, value)
    return value
  }

  const recent = base.wells.filter(
    (w) => (w.months[period]?.petroleum ?? 0) > 0 || (previous !== null && (w.months[previous]?.petroleum ?? 0) > 0),
  )
  const pools = new Map<string, { scope: 'basin' | 'state'; list: Candidate[] }>()
  const candidates = new Map<AnpWell, Candidate | null>()

  function candidateOf(c: AnpWell): Candidate | null {
    if (candidates.has(c)) return candidates.get(c)!
    const b = baseRateOf(c)
    let out: Candidate | null = null
    if (b !== null) {
      const m = c.months[period]
      const active = (m?.petroleum ?? 0) > 0
      const now = rateOf(m, period)
      const before = previous ? rateOf(c.months[previous], previous) : null
      out = {
        well: c,
        base: b,
        petroleum: active ? m!.petroleum : null,
        rate: now && now.uptime >= p.rateMinUptime ? now.rate : null,
        bsw: active ? bswOf(m!.petroleum, m!.water) : null,
        uptime: active ? uptimeOf(m!.hours, period) : null,
        factor: now && before && now.uptime >= p.rateMinUptime && before.uptime >= p.rateMinUptime ? now.rate / before.rate : null,
      }
    }
    candidates.set(c, out)
    return out
  }

  function poolFor(w: AnpWell) {
    const key = `${w.basin}\u0000${w.state}\u0000${w.operator}`
    let pool = pools.get(key)
    if (!pool) {
      const toCandidates = (ws: AnpWell[]) => ws.map(candidateOf).filter((c): c is Candidate => c !== null)
      let list = toCandidates(recent.filter((c) => c.basin === w.basin && c.operator !== w.operator))
      let scope: 'basin' | 'state' = 'basin'
      if (list.length < p.minPeers) {
        list = toCandidates(recent.filter((c) => c.state === w.state && c.operator !== w.operator))
        scope = 'state'
      }
      list.sort((a, b) => a.base - b.base)
      pool = { scope, list }
      pools.set(key, pool)
    }
    return pool
  }

  const lowerBound = (list: Candidate[], v: number) => {
    let lo = 0
    let hi = list.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (list[mid]!.base < v) lo = mid + 1
      else hi = mid
    }
    return lo
  }

  /** Poços parecidos com `w` e o critério usado. */
  function similarTo(w: AnpWell) {
    const pool = poolFor(w)
    const baseRate = baseRateOf(w)
    if (!pool.list.length) return { criterion: null, baseRate, rateMin: null, rateMax: null, list: [] as Candidate[] }
    if (baseRate !== null) {
      const rateMin = baseRate / p.similarBand
      const rateMax = baseRate * p.similarBand
      const band = pool.list.slice(lowerBound(pool.list, rateMin), lowerBound(pool.list, rateMax * (1 + 1e-12)))
      if (band.length >= p.minPeers)
        return { criterion: `${pool.scope}-band` as PeerCriterion, baseRate, rateMin, rateMax, list: band }
    }
    return { criterion: pool.scope as PeerCriterion, baseRate, rateMin: null, rateMax: null, list: pool.list }
  }

  function statsFor(w: AnpWell): PeerStats {
    const s = similarTo(w)
    const pick = (k: 'petroleum' | 'rate' | 'bsw' | 'uptime' | 'factor') => {
      const out: number[] = []
      for (const c of s.list) if (c[k] !== null) out.push(c[k])
      return out
    }
    const factors = pick('factor')
    return {
      criterion: s.criterion,
      rateMin: s.rateMin,
      rateMax: s.rateMax,
      baseRate: s.baseRate,
      count: s.list.length,
      operators: new Set(s.list.map((c) => c.well.operator)).size,
      petroleum: median(pick('petroleum')),
      rate: median(pick('rate')),
      bsw: median(pick('bsw')),
      uptime: median(pick('uptime')),
      factor: factors.length >= p.minPeers ? clamp(median(factors)!, p.peerFactorMin, p.peerFactorMax) : null,
    }
  }

  return { similarTo, statsFor, baseRateOf }
}

/** Calcula a fila de uma operadora (e, opcionalmente, de um campo), ordenada pelo R$ em risco. */
export function analyze(base: Dataset, scope: Scope, p: EngineParams): RankedWell[] {
  const q = base.periods.length - 1
  const period = base.periods[q]
  if (!period) return []
  const previous = previousPeriodOf(base.periods)
  const own = base.wells.filter(isProducer).filter((w) => w.operator === scope.operator && (!scope.field || w.fields.includes(scope.field)))
  const peerIndex = createPeerIndex(base, p)

  return own
    .map((w): RankedWell => {
      const m = w.months[period]
      const petroleum = m?.petroleum ?? 0
      const water = m?.water ?? 0
      const hours = m?.hours ?? 0
      const uptime = uptimeOf(hours, period)
      const bsw = bswOf(petroleum, water)
      const peers = peerIndex.statsFor(w)
      const series: SeriesPoint[] = base.periods.map((per) => {
        const r = w.months[per]
        return {
          period: per,
          petroleum: r ? r.petroleum : null,
          water: r ? r.water : null,
          uptime: r ? uptimeOf(r.hours, per) : null,
          rate: rateOf(r, per)?.rate ?? null,
        }
      })
      const prev = previous ? (w.months[previous]?.petroleum ?? 0) : null

      // Produção normalizada pelo tempo produzido (RN-52).
      const now = rateOf(m, period)
      const operated = now?.uptime ?? uptime
      const rate = now?.rate ?? (hours > 0 ? 0 : null)

      // Curva de declínio e vazão esperada (RN-53).
      const history = validRates(w, base.periods, q, p)
      const curve = fitDeclineCurve(history, base.periods, q, p)
      let expectedRate: number | null = null
      let expectedSource: ExpectedSource | null = null
      if ((prev ?? 0) > 0 && curve) {
        expectedRate = curve.points.at(-1)!.rate
        expectedSource = 'curve'
      } else if ((prev ?? 0) > 0) {
        const last = history.at(-1)?.rate ?? rateOf(w.months[previous!], previous!)!.rate
        expectedRate = last * (peers.factor ?? 1)
        expectedSource = 'previous'
      } else if (now) {
        expectedRate = now.rate
        expectedSource = 'current'
      }

      // R$ em risco = vazão abaixo da esperada enquanto operou + horas paradas além do normal dos parecidos (RN-55).
      const target = clamp(peers.uptime ?? p.uptimeTarget, p.uptimeInvestigate, 1)
      const compared = expectedSource === 'curve' || expectedSource === 'previous'
      const rateLossBbl = compared ? Math.max(0, expectedRate! * operated - petroleum) : 0
      let downtimeLossBbl = expectedRate !== null ? expectedRate * Math.max(0, target - operated) : 0
      if (expectedSource === 'current') downtimeLossBbl = Math.min(downtimeLossBbl, petroleum * p.downtimeCap)
      const lossBbl = rateLossBbl + downtimeLossBbl
      const dev = compared && rate !== null && operated >= p.rateMinUptime ? rate / expectedRate! - 1 : null

      const lowUptime = hours > 0 && uptime < target - p.uptimeGap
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
            (peers.uptime !== null ? `; os poços parecidos operaram ${Math.round(peers.uptime * 100)}%.` : '.'),
        })
      if (dev !== null && dev <= p.observeThreshold && !stopped)
        reasons.push({
          kind: 'drop',
          tone: dev <= p.investigateThreshold ? 'amber' : 'primary',
          text:
            `Vazão por dia produzido ${fmt1(Math.abs(dev) * 100)}% abaixo ${expectedSource === 'curve' ? 'da curva de declínio' : 'do esperado'} ` +
            `(${fmt1(expectedRate!)} bbl/dia esperados, ${fmt1(rate!)} reais).`,
        })
      if (bsw !== null && peers.bsw !== null && bsw - peers.bsw >= p.waterMargin)
        reasons.push({ kind: 'water', tone: 'primary', text: `Água em ${Math.round(bsw * 100)}% do fluido (BSW); a mediana dos poços parecidos é ${Math.round(peers.bsw * 100)}%.` })
      if (curve && curve.factor < p.trendAlertFactor)
        reasons.push({ kind: 'trend', tone: 'neutral', text: `Curva de declínio: queda de ${fmt1(curve.decline * 100)}% ao mês (ajustada em ${curve.months} meses).` })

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
        rate,
        previous: prev,
        expected: compared ? petroleum + lossBbl : null,
        expectedRate,
        expectedSource,
        targetUptime: target,
        curve,
        ownFactor: curve?.factor ?? null,
        dev,
        rateLossBbl,
        downtimeLossBbl,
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

/**
 * Poços parecidos com `w` (mesma definição usada na fila, RN-51), do mais próximo em vazão base ao mais distante.
 * Devolve também o critério e a faixa, para a tela explicar por que são esses.
 */
export function similarPeers(base: Dataset, w: AnpWell, p: EngineParams) {
  const index = createPeerIndex(base, p)
  const s = index.similarTo(w)
  const ref = s.baseRate
  const wells = [...s.list]
    .sort((a, b) => (ref ? Math.abs(Math.log(a.base / ref)) - Math.abs(Math.log(b.base / ref)) : b.base - a.base))
    .map((c) => ({ well: c.well, baseRate: c.base }))
  return { criterion: s.criterion, baseRate: s.baseRate, rateMin: s.rateMin, rateMax: s.rateMax, wells }
}

/** Campos da operadora (campo principal de cada poço), em ordem alfabética. */
export function fieldsOf(base: Dataset, operator: string): string[] {
  return [...new Set(base.wells.filter((w) => w.operator === operator).map((w) => w.field))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
}
