/**
 * Formatos de resposta da API. Espelham backend/src/modules/** /*.types.ts.
 * Referência completa: backend/docs/endpoints.md ou http://localhost:3333/docs.
 */
import type { AlertState, DecisionStatus, Reason, Status } from '../domain/types'

export interface Pagination {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface Decision {
  wellId: string
  status: DecisionStatus
  note: string
  period: string | null
  decidedAt: string
}

export interface QueueItem {
  rank: number
  wellId: string
  wellOperatorName: string
  operator: string
  field: string
  fields: string[]
  basin: string
  state: string
  installation: string
  api: number | null
  period: string
  petroleum: number
  water: number
  gas: number
  hours: number
  uptime: number
  bsw: number | null
  /** Vazão por dia produzido: petróleo ÷ fração do mês operada. */
  rate: number | null
  previous: number | null
  /** Petróleo esperado no mês (média diária) = real + perda. */
  expected: number | null
  expectedRate: number | null
  expectedSource: ExpectedSource | null
  targetUptime: number
  /** Desvio da vazão por dia produzido frente à esperada. */
  dev: number | null
  rateLossBbl: number
  downtimeLossBbl: number
  lossBbl: number
  /** R$ em risco no mês. É o valor mostrado. */
  loss: number
  /** R$ em risco × peso da confiança. A fila é ordenada por ele. */
  adjustedLoss: number
  /** "baixa": poço novo, curva-tipo dos parecidos ou ajuste com poucos meses. */
  confianca: Confidence
  motivo_confianca: string | null
  alert: AlertState
  status: Status
  decision: Decision | null
  reasons: Reason[]
}

export interface SeriesPoint {
  period: string
  petroleum: number | null
  water: number | null
  uptime: number | null
  rate: number | null
}

/** curve = curva de declínio; typical = pico × curva-tipo dos parecidos com a mesma idade; previous = último mês válido × variação dos parecidos; current = sem histórico. */
export type ExpectedSource = 'curve' | 'previous' | 'current' | 'typical'
export type Confidence = 'normal' | 'baixa'
export type FitRestart = 'young' | 'jump'
export type PeerCriterion = 'basin-band' | 'basin' | 'state-band' | 'state'

export interface DeclineCurve {
  model: 'exponential'
  qi: number
  factor: number
  decline: number
  clamped: boolean
  from: string
  to: string
  months: number
  points: { period: string; rate: number }[]
}

/** Curva-tipo dos poços parecidos com a mesma idade: pico do poço × mediana de r(k). */
export interface TypeCurve {
  count: number
  scope: 'basin' | 'state'
  peak: string
  peakRate: number
  months: number
  ratio: number
  rate: number
  points: { period: string; rate: number }[]
}

export interface PeerStats {
  criterion: PeerCriterion | null
  rateMin: number | null
  rateMax: number | null
  baseRate: number | null
  count: number
  operators: number
  petroleum: number | null
  rate: number | null
  bsw: number | null
  uptime: number | null
  factor: number | null
}

export interface QueueWellDetail extends QueueItem {
  contract: string
  stream: string
  installationType: string
  ownFactor: number | null
  curve: DeclineCurve | null
  typical: TypeCurve | null
  /** Meses de produção; null quando o poço já produzia no primeiro mês do banco. */
  age: number | null
  /** Pico de onde o ajuste partiu; os meses antes dele são a subida inicial (fora do ajuste). */
  peakPeriod: string | null
  fitRestart: FitRestart | null
  series: SeriesPoint[]
  peers: PeerStats
  queueSize: number
}

export interface QueueMeta {
  operator: string
  field: string
  period: string | null
  previousPeriod: string | null
  periods: string[]
}

export interface QueuePage {
  data: QueueItem[]
  meta: QueueMeta & Pagination
}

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

export interface QueueSummary extends QueueMeta {
  totals: {
    wells: number
    producing: number
    petroleum: number
    water: number
    gas: number
    bsw: number | null
    loss: number
    investigateLoss: number
    decided: number
    alerts: number
    byStatus: Record<Status, number>
  }
  fields: FieldSummary[]
  topLosses: QueueItem[]
  firstWellId: string | null
}

export interface WellOption {
  wellId: string
  field: string
  rank: number
}

export interface BasinOperator {
  operator: string
  wells: number
  petroleum: number
  perWell: number | null
  bsw: number | null
  uptime: number | null
}

export interface NeighborWell {
  wellId: string
  operator: string
  field: string
  petroleum: number
  bsw: number | null
  uptime: number
  rate: number | null
  baseRate: number
  change: number | null
}

export interface NeighborsResponse {
  wellId: string
  operator: string
  basin: string
  period: string
  previousPeriod: string | null
  criterion: PeerCriterion | null
  baseRate: number | null
  rateMin: number | null
  rateMax: number | null
  operators: BasinOperator[]
  peers: { data: NeighborWell[]; meta: Pagination }
}

export interface OperatorSummary {
  operator: string
  wells: number
  producingWells: number
  basins: number
  fields: number
  petroleum: number
  water: number
  gasTotal: number
  bsw: number | null
}

export interface PeriodSummary {
  period: string
  days: number
  wells: number
  producingWells: number
  operators: number
  petroleum: number
  water: number
  gasTotal: number
  bsw: number | null
  sourceFile: string
  importedAt: string
  anpUpdatedAt: string | null
}

export interface ImportResult {
  file: string
  status: 'imported' | 'skipped' | 'failed'
  periods: string[]
  replacedPeriods: string[]
  rows: number
  records: number
  reason?: string
}

/** Filtros de situação aceitos por GET /api/v1/queue. */
export type StatusFilter = 'all' | 'priority' | 'decided' | Status

/** Valores dos parâmetros da fila, em unidades de gente (10 = 10%). Espelha parameters.definitions.ts do backend. */
export interface ParameterValues {
  investigateDrop: number
  observeDrop: number
  uptimeInvestigate: number
  uptimeGap: number
  barrelPrice: number
  lossDays: number
  barrelPriceNote: string
  uptimeTarget: number
  downtimeCap: number
  waterMargin: number
  minPeers: number
  peerFactorMin: number
  peerFactorMax: number
  ownFactorMin: number
  ownFactorMax: number
  trendWindow: number
  curveMinMonths: number
  rateMinUptime: number
  similarBand: number
  trendAlert: number
  youngMonths: number
  newMonths: number
  jumpThreshold: number
  confidenceWeight: number
  typeCurveDrop: number
  uptimeBarLow: number
  fieldHealthyLow: number
  variationGap: number
  idleMonths: number
  idleRadiusKm: number
  idleDepthBand: number
  idleRegistryDiscount: number
}

export type ParameterKey = keyof ParameterValues
export type ParameterUnit = 'percent' | 'points' | 'brl_per_bbl' | 'days' | 'times' | 'wells' | 'months' | 'factor' | 'km' | 'text'

interface BaseParameterDefinition {
  key: ParameterKey
  label: string
  description: string
  group: 'triage' | 'value' | 'advanced' | 'idle'
  section?: 'calculation' | 'display'
  unit: ParameterUnit
}

export type ParameterDefinition =
  | (BaseParameterDefinition & { type: 'number'; default: number; min: number; max: number; step: number; integer?: boolean })
  | (BaseParameterDefinition & { type: 'text'; default: string; maxLength: number })

export interface ParametersState {
  values: ParameterValues
  defaults: ParameterValues
  definitions: ParameterDefinition[]
  customized: ParameterKey[]
  updatedAt: string | null
}

export interface QueueImpact {
  wells: number
  byAlert: Record<AlertState, number>
  loss: number
  investigateLoss: number
}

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

export interface RadarPage {
  data: RadarItem[]
  meta: RadarMeta & { counts: Record<RadarLevel, number>; page: number; pageSize: number; total: number; totalPages: number }
}

export interface RadarWell {
  meta: RadarMeta
  data: Omit<RadarItem, 'rank'> | null
}

export interface MapHistoryPoint {
  period: string
  alert: AlertState
  loss: number
}

export interface MapWell {
  wellId: string
  rank: number
  field: string
  latitude: number
  longitude: number
  placement: 'exact' | 'field'
  alert: AlertState
  status: Status
  loss: number
  petroleum: number
  probability: number | null
  radarLevel: RadarLevel | null
  history: MapHistoryPoint[]
}

export interface MapResponse {
  meta: {
    operator: string
    field: string
    period: string | null
    periods: string[]
    targetPeriod: string | null
    total: number
    exact: number
    approximate: number
    missing: number
    hasLocations: boolean
    center: { latitude: number; longitude: number } | null
  }
  data: MapWell[]
}

// ── Poços parados (GET /api/v1/idle…) ────────────────────────────────────────

export type IdleLayer = 'history' | 'registry'
export type IdleConfidence = 'alta' | 'média' | 'baixa'
export type IdleDecisionStatus = 'Avaliar reativação' | 'Reativação proposta' | 'Descartado'

export interface IdleDecision {
  wellId: string
  status: IdleDecisionStatus
  note: string
  period: string | null
  decidedAt: string
}

export interface IdleItem {
  rank: number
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
  revenueLow: number
  revenueYear: number
  revenueHigh: number
  confidence: IdleConfidence
  confidenceReasons: string[]
  peers: number
  sameFormationPeers: number
  peerMedianRate: number | null
  score: number
  inQueue: boolean
  decision: IdleDecision | null
}

export interface IdleNeighbor {
  wellId: string
  operator: string
  field: string
  latitude: number | null
  longitude: number | null
  distanceKm: number | null
  sameField: boolean
  sameFormation: boolean
  depth: number | null
  formation: string
  rate: number | null
  petroleum: number
}

export interface IdleSignal {
  kind: 'water' | 'downtime' | 'decline' | 'collective' | 'short'
  text: string
}

export interface IdleDetail extends IdleItem {
  latitude: number | null
  longitude: number | null
  depth: number | null
  formation: string
  category: string
  reclassification: string
  factor: number | null
  method: 'model' | 'baseline' | 'neighbors'
  signals: IdleSignal[]
  drivers: { key: string; label: string; weight: number }[]
  neighbors: IdleNeighbor[]
  series: { period: string; petroleum: number; water: number; uptime: number; rate: number | null }[]
}

export interface IdleEvaluation {
  samples: number
  trainSamples: number
  testSamples: number
  testedOn: string[]
  modelError: number | null
  baselineError: number | null
  usesModel: boolean
  baselineFactor: number
  bandLow: number
  bandHigh: number
  coverage: number | null
  ready: boolean
  /** Fração do tempo operando (média dos poços produzindo) usada na receita por ano. */
  uptime: number
}

export interface IdleLayerTotals {
  wells: number
  probable: number
  revenueYear: number
}

export interface IdlePage {
  data: IdleItem[]
  meta: {
    operator: string
    field: string
    basin: string
    period: string | null
    layer: IdleLayer
    totals: Record<IdleLayer, IdleLayerTotals>
    counts: Record<IdleConfidence, number>
    evaluation: IdleEvaluation | null
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
}

export interface IdleAreas {
  period: string | null
  fields: { field: string; basin: string; history: number; registry: number; revenueYear: number }[]
  basins: { basin: string; history: number; registry: number; revenueYear: number }[]
}
