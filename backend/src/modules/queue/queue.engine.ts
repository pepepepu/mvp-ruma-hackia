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
  /** Idade (meses de produção) abaixo da qual o poço é jovem: o ajuste da curva parte do pico. */
  youngMonths: number
  /** Idade abaixo da qual o poço é novo: sem curva própria, usa a curva-tipo dos parecidos, com confiança baixa. */
  newMonths: number
  /** Salto de vazão (fração, 0,3 = +30%) entre dois meses válidos seguidos que reinicia o ajuste da curva. */
  jumpThreshold: number
  /** Peso do R$ em risco na ordem da fila quando a confiança é baixa (1 = igual aos demais). */
  confidenceWeight: number
  /** Com confiança baixa, só vai para Investigar com vazão este tanto abaixo da curva-tipo (negativo: −0,3 = 30% abaixo). */
  typeCurveInvestigate: number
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

export const ALL_OPERATORS = '\u0000*'

export interface Scope {
  operator: string
  field: string
}

export type AlertState = 'Investigar' | 'Observar' | 'Pode esperar' | 'Sem referência'
export type DecisionStatus = 'Visita marcada' | 'Visitado' | 'Descartado'
export type Status = AlertState | DecisionStatus

export const ALERT_STATES: AlertState[] = ['Investigar', 'Observar', 'Pode esperar', 'Sem referência']
export const DECISION_STATUSES: DecisionStatus[] = ['Visita marcada', 'Visitado', 'Descartado']
export const STATUSES: Status[] = [...ALERT_STATES, ...DECISION_STATUSES]

export type ReasonKind = 'stopped' | 'downtime' | 'drop' | 'water' | 'trend' | 'confidence'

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
 * Curva-tipo dos poços parecidos com a mesma idade: mediana, entre os candidatos, da vazão de cada mês depois do
 * pico dividida pela vazão do próprio pico. A vazão esperada é o pico do poço × a mediana no mês atual.
 */
export interface TypeCurve {
  /** Candidatos que entraram e onde foram buscados (bacia; estado quando a bacia tinha poucos). */
  count: number
  scope: 'basin' | 'state'
  /** Pico do poço avaliado e meses entre ele e o mês da fila. */
  peak: string
  peakRate: number
  months: number
  /** Mediana de r(k) no mês da fila. */
  ratio: number
  /** Vazão esperada = pico × ratio. */
  rate: number
  /** Curva-tipo em cada mês, do pico até o mês da fila: pico × mediana de r(k). */
  points: { period: string; rate: number }[]
}

/** Como o ajuste foi montado: normal (últimos meses), a partir do pico de um poço jovem, ou a partir de um salto. */
export type FitRestart = 'young' | 'jump'

/**
 * De onde vem a vazão esperada:
 * - curve: curva de declínio do próprio poço;
 * - previous: último mês válido × variação dos poços parecidos (histórico curto demais para a curva);
 * - current: sem produção no mês anterior; a própria vazão do mês, que só mede as horas paradas;
 * - typical: poço novo ou com pouco histórico após o pico; pico do poço × curva-tipo dos parecidos com a mesma idade.
 */
export type ExpectedSource = 'curve' | 'previous' | 'current' | 'typical'
export type Confidence = 'normal' | 'baixa'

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
  /** Curva-tipo dos parecidos com a mesma idade, quando é ela a base do esperado. */
  typical: TypeCurve | null
  /** Meses de produção até o mês da fila (início = primeiro mês válido com petróleo); null quando já produzia no 1º mês do banco. */
  age: number | null
  /** Mês do pico, quando o ajuste partiu dele (poço jovem ou salto); os meses antes dele ficam fora do ajuste. */
  peakPeriod: string | null
  fitRestart: FitRestart | null
  confianca: Confidence
  motivo_confianca: string | null
  ownFactor: number | null
  /** Desvio da vazão por dia produzido frente à esperada. */
  dev: number | null
  rateLossBbl: number
  downtimeLossBbl: number
  lossBbl: number
  /** R$ em risco no mês. */
  loss: number
  /** R$ em risco × peso da confiança. Só ordena a fila; a tela mostra o `loss`. */
  adjustedLoss: number
  state: AlertState
  reasons: Reason[]
  series: SeriesPoint[]
  peers: PeerStats
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
/** 2026-08 → "ago/26". */
const monthText = (period: string) => `${MONTHS[Number(period.slice(5, 7)) - 1]}/${period.slice(2, 4)}`
const fmt1 = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
const rank = (s: AlertState) => (s === 'Investigar' ? 0 : s === 'Observar' ? 1 : s === 'Pode esperar' ? 2 : 3)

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

export interface FitSelection {
  /** Meses que entram no ajuste, em ordem. */
  points: RatePoint[]
  /** Pico do trecho, quando o ajuste parte dele (poço jovem ou salto); null no caso normal. */
  peak: RatePoint | null
  restart: FitRestart | null
}

/**
 * Escolhe os meses do ajuste da curva (RN-53).
 * - Poço maduro sem salto: os últimos `trendWindow` meses válidos, como sempre.
 * - Poço jovem: dentro dessa janela, só do pico em diante. Os meses antes dele são a subida inicial.
 * - Qualquer poço com salto de vazão > `jumpThreshold` entre dois meses válidos seguidos (retomada ou intervenção):
 *   o ajuste começa no salto mais recente, ou no pico depois dele.
 * O pico é o mês de maior vazão entre os meses do trecho; o mês da fila nunca entra (`history` termina antes dele).
 */
export function selectFitPoints(history: RatePoint[], young: boolean, p: EngineParams): FitSelection {
  const from = Math.max(0, history.length - p.trendWindow)
  let jump = -1
  for (let i = Math.max(1, from); i < history.length; i++) if (history[i]!.rate > history[i - 1]!.rate * (1 + p.jumpThreshold)) jump = i
  if (!young && jump < 0) return { points: history.slice(from), peak: null, restart: null }
  const segment = history.slice(jump >= 0 ? jump : from)
  let top = 0
  segment.forEach((pt, i) => {
    if (pt.rate > segment[top]!.rate) top = i
  })
  const points = segment.slice(top)
  return { points, peak: points[0] ?? null, restart: young ? 'young' : 'jump' }
}

/** Nome do período (AAAA-MM) de um número de mês de calendário (monthNumber). */
const periodOfMonth = (t: number) => `${Math.floor((t - 1) / 12)}-${String(((t - 1) % 12) + 1).padStart(2, '0')}`

/** Vida de um poço no banco: meses válidos, início de produção e se o início é conhecido. */
interface Life {
  rates: RatePoint[]
  byMonth: Map<number, RatePoint>
  /** Mês de calendário do início de produção (primeiro mês válido com petróleo); null sem produção. */
  startT: number | null
  /** Já produzia no primeiro mês do banco: o início de produção é anterior e a idade não é conhecida. */
  censored: boolean
}

function lifeOf(w: AnpWell, periods: string[], p: EngineParams): Life {
  const rates = validRates(w, periods, periods.length, p)
  const firstProduced = periods.findIndex((per) => (w.months[per]?.petroleum ?? 0) > 0)
  const censored = firstProduced === 0
  const first = rates[0]
  const startT = firstProduced < 0 ? null : first ? first.t : monthNumber(periods[firstProduced]!)
  return { rates, byMonth: new Map(rates.map((r) => [r.t, r])), startT, censored }
}

/** Meses de produção até o mês da fila, contando os dois extremos (1 = começou no mês da fila). Infinity: início desconhecido. */
function ageOf(life: Life, queueT: number): number {
  return life.censored || life.startT === null ? Infinity : queueT - life.startT + 1
}

/**
 * Curva-tipo dos poços com a mesma idade (RN-53).
 * Candidatos: qualquer poço da bacia (mesmo da mesma operadora, menos o próprio) cujo início de produção é conhecido.
 * Cada um é visto na mesma idade do poço avaliado: o pico dele é o mês de maior vazão nos primeiros (idade − 1) meses
 * de produção. Entra se tiver vazão válida k meses depois do próprio pico, onde k = meses do pico do poço até a fila.
 * r(k) = vazão k meses depois do pico ÷ vazão do pico. Com menos de minPeers candidatos na bacia, vale o estado.
 */
export function createTypeCurveIndex(base: Dataset, p: EngineParams) {
  const q = base.periods.length - 1
  const queueT = monthNumber(base.periods[q]!)
  const lives = new Map<AnpWell, Life>()
  const life = (w: AnpWell) => {
    let l = lives.get(w)
    if (!l) lives.set(w, (l = lifeOf(w, base.periods, p)))
    return l
  }
  let known: AnpWell[] | null = null
  const pools = new Map<string, AnpWell[]>()
  const poolOf = (scope: 'basin' | 'state', w: AnpWell) => {
    known ??= base.wells.filter((c) => !life(c).censored && life(c).startT !== null && life(c).rates.length > 0)
    const key = `${scope}\u0000${scope === 'basin' ? w.basin : w.state}`
    let list = pools.get(key)
    if (!list) pools.set(key, (list = known.filter((c) => (scope === 'basin' ? c.basin === w.basin : c.state === w.state))))
    return list
  }

  /** r(1..k) de cada candidato com vazão válida em k; o pico dele é buscado nos primeiros (age − 1) meses. */
  function ratios(list: AnpWell[], self: AnpWell, age: number, k: number): number[][] {
    const out: number[][] = []
    for (const c of list) {
      if (c === self) continue
      const l = life(c)
      const last = l.startT! + age - 2
      let peak: RatePoint | null = null
      for (const pt of l.rates) {
        if (pt.t > last) break
        if (!peak || pt.rate > peak.rate) peak = pt
      }
      if (!peak || !l.byMonth.has(peak.t + k)) continue
      const r: number[] = []
      for (let j = 1; j <= k; j++) {
        const at = l.byMonth.get(peak.t + j)
        r[j] = at ? at.rate / peak.rate : NaN
      }
      out.push(r)
    }
    return out
  }

  return {
    /** Curva-tipo para um poço de idade `age` cujo pico foi `peak`; null com menos de minPeers candidatos (bacia e estado). */
    reference(w: AnpWell, age: number, peak: RatePoint): TypeCurve | null {
      const k = queueT - peak.t
      if (k < 1 || !Number.isFinite(age)) return null
      for (const scope of ['basin', 'state'] as const) {
        const rs = ratios(poolOf(scope, w), w, age, k)
        if (rs.length < p.minPeers) continue
        const points = [{ period: periodOfMonth(peak.t), rate: peak.rate }]
        for (let j = 1; j <= k; j++) {
          const m = median(rs.map((r) => r[j]!).filter((v) => !Number.isNaN(v)))
          if (m !== null) points.push({ period: periodOfMonth(peak.t + j), rate: peak.rate * m })
        }
        const ratio = median(rs.map((r) => r[k]!))!
        return { count: rs.length, scope, peak: periodOfMonth(peak.t), peakRate: peak.rate, months: k, ratio, rate: peak.rate * ratio, points }
      }
      return null
    },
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
  const own = base.wells.filter(isProducer).filter((w) => (scope.operator === ALL_OPERATORS || w.operator === scope.operator) && (!scope.field || w.fields.includes(scope.field)))
  const peerIndex = createPeerIndex(base, p)
  const typeIndex = createTypeCurveIndex(base, p)
  const queueT = monthNumber(period)
  const lives = new Map<AnpWell, Life>()

  const ranked = own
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
      // Poço jovem ou com salto: a curva parte do pico, e sem meses suficientes vale a curva-tipo dos parecidos.
      const history = validRates(w, base.periods, q, p)
      let life = lives.get(w)
      if (!life) lives.set(w, (life = lifeOf(w, base.periods, p)))
      const age = ageOf(life, queueT)
      const young = age < p.youngMonths
      const isNew = age < p.newMonths
      const fit = selectFitPoints(history, young, p)
      let curve: DeclineCurve | null = null
      let typical: TypeCurve | null = null
      let expectedRate: number | null = null
      let expectedSource: ExpectedSource | null = null
      let noReference = false
      if ((prev ?? 0) > 0) {
        curve = isNew ? null : fitDeclineCurve(fit.points, base.periods, q, p)
        if (curve) {
          expectedRate = curve.points.at(-1)!.rate
          expectedSource = 'curve'
        } else if (young || fit.restart) {
          typical = fit.peak && Number.isFinite(age) ? typeIndex.reference(w, age, fit.peak) : null
          if (typical) {
            expectedRate = typical.rate
            expectedSource = 'typical'
          } else if (Number.isFinite(age)) noReference = true
        }
        if (!curve && !typical && !noReference) {
          const last = history.at(-1)?.rate ?? rateOf(w.months[previous!], previous!)!.rate
          expectedRate = last * (peers.factor ?? 1)
          expectedSource = 'previous'
        }
      } else if (now) {
        expectedRate = now.rate
        expectedSource = 'current'
      }

      // R$ em risco = vazão abaixo da esperada enquanto operou + horas paradas além do normal dos parecidos (RN-55).
      const target = clamp(peers.uptime ?? p.uptimeTarget, p.uptimeInvestigate, 1)
      const compared = expectedSource === 'curve' || expectedSource === 'previous' || expectedSource === 'typical'
      const rateLossBbl = compared ? Math.max(0, expectedRate! * operated - petroleum) : 0
      let downtimeLossBbl = expectedRate !== null ? expectedRate * Math.max(0, target - operated) : 0
      if (expectedSource === 'current') downtimeLossBbl = Math.min(downtimeLossBbl, petroleum * p.downtimeCap)
      const lossBbl = rateLossBbl + downtimeLossBbl
      const loss = Math.round(lossBbl * p.lossDays * p.barrelPrice)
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
            `Vazão por dia produzido ${fmt1(Math.abs(dev) * 100)}% abaixo ${expectedSource === 'curve' ? 'da curva de declínio' : expectedSource === 'typical' ? 'da curva-tipo dos poços parecidos' : 'do esperado'} ` +
            `(${fmt1(expectedRate!)} bbl/dia esperados, ${fmt1(rate!)} reais).`,
        })
      if (bsw !== null && peers.bsw !== null && bsw - peers.bsw >= p.waterMargin)
        reasons.push({ kind: 'water', tone: 'primary', text: `Água em ${Math.round(bsw * 100)}% do fluido (BSW); a mediana dos poços parecidos é ${Math.round(peers.bsw * 100)}%.` })
      if (curve && curve.factor < p.trendAlertFactor)
        reasons.push({ kind: 'trend', tone: 'neutral', text: `Curva de declínio: queda de ${fmt1(curve.decline * 100)}% ao mês (ajustada em ${curve.months} meses).` })

      let state: AlertState =
        stopped || (dev !== null && dev <= p.investigateThreshold) || (lowUptime && uptime < p.uptimeInvestigate && lossBbl > 0)
          ? 'Investigar'
          : (dev !== null && dev <= p.observeThreshold) || lowUptime
            ? 'Observar'
            : 'Pode esperar'

      // Confiança (RN-66): poço novo, curva-tipo ou ajuste no mínimo de meses valem menos que uma curva própria longa.
      const restricted = fit.restart !== null && (prev ?? 0) > 0
      let confianca: Confidence = 'normal'
      let motivo: string | null = null
      if (isNew) {
        confianca = 'baixa'
        motivo = `Poço novo (${age} ${age === 1 ? 'mês' : 'meses'} de produção)`
      } else if (typical) {
        confianca = 'baixa'
        motivo = `Curva-tipo de ${typical.count} poços parecidos`
      } else if (noReference || (restricted && (!curve || curve.months <= p.curveMinMonths))) {
        confianca = 'baixa'
        motivo = 'Ajuste com poucos meses'
      }

      // Com confiança baixa, a situação máxima é Observar, salvo vazão bem abaixo da curva-tipo dos parecidos.
      let capped = false
      if (noReference && !stopped) state = 'Sem referência'
      else if (confianca === 'baixa' && state === 'Investigar' && !stopped) {
        let typeDev: number | null = null
        if (expectedSource === 'typical') typeDev = dev
        else if (fit.peak && Number.isFinite(age) && rate !== null && operated >= p.rateMinUptime) {
          const ref = typeIndex.reference(w, age, fit.peak)
          if (ref) typeDev = rate / ref.rate - 1
        }
        if (typeDev === null || typeDev > p.typeCurveInvestigate) {
          state = 'Observar'
          capped = true
        }
      }
      if (confianca === 'baixa') {
        const note = capped ? ' Situação limitada a Observar por baixa confiança.' : ''
        const text =
          noReference
            ? `Sem referência: ${isNew ? `poço novo (${age} ${age === 1 ? 'mês' : 'meses'} de produção)` : 'poucos meses desde o pico'} e poucos poços parecidos com a mesma idade para montar a curva-tipo. O R$ em risco não é calculado e o poço fica no fim da fila.`
            : isNew
              ? `Poço novo: ${age} ${age === 1 ? 'mês' : 'meses'} de produção. A queda após o pico é esperada; ` +
                (typical ? 'comparado à curva-tipo dos parecidos.' : 'sem curva-tipo dos parecidos para comparar.') +
                note
              : typical
                ? `Curva-tipo de ${typical.count} poços parecidos com a mesma idade, a partir do pico de ${monthText(typical.peak)}.${note}`
                : `Ajuste com poucos meses${curve ? ` (${curve.months} meses desde ${fit.restart === 'jump' ? 'a retomada' : 'o pico'})` : ''}: a curva própria vale menos.${note}`
        reasons.push({ kind: 'confidence', tone: 'neutral', text })
      }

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
        typical,
        age: Number.isFinite(age) ? age : null,
        peakPeriod: fit.peak ? periodOfMonth(fit.peak.t) : null,
        fitRestart: fit.peak ? fit.restart : null,
        confianca,
        motivo_confianca: motivo,
        ownFactor: curve?.factor ?? null,
        dev,
        rateLossBbl,
        downtimeLossBbl,
        lossBbl,
        loss,
        adjustedLoss: Math.round(loss * (confianca === 'baixa' ? p.confidenceWeight : 1)),
        state,
        reasons,
        series,
        peers,
      }
    })

  // Ordem: R$ em risco ajustado pelo peso da confiança (o que a tela mostra continua sendo o R$ em risco inteiro).
  // Poço sem referência vai para o fim.
  const last = (r: RankedWell) => (r.state === 'Sem referência' ? 1 : 0)
  return ranked.sort(
    (a, b) => last(a) - last(b) || b.adjustedLoss - a.adjustedLoss || rank(a.state) - rank(b.state) || b.petroleum - a.petroleum || a.id.localeCompare(b.id),
  )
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
