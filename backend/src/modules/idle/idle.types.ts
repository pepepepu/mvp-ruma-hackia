/** Formatos de resposta das rotas de poços parados. Descritos em docs/endpoints.md. */
import type { IdleDecision } from './idle.decisions.ts'
import type { IdleConfidence, IdleLayer, StopSignal } from './idle.engine.ts'

/** Um poço parado (linha da tabela). Volumes em bbl por dia produzido; receitas em R$ por ano. */
export interface IdleItem {
  /** Posição no escopo e na camada, pela receita provável × peso da confiança. Não muda com filtros. */
  rank: number
  wellId: string
  layer: IdleLayer
  operator: string
  field: string
  basin: string
  state: string
  /** Situação na Tabela de Poços da ANP; null quando o poço não está nela. */
  situation: string | null
  registered: boolean
  /** Último mês com produção; null na camada "só cadastro". */
  lastPeriod: string | null
  monthsIdle: number | null
  /** Vazão por dia produzido antes de parar; null na camada "só cadastro". */
  preRate: number | null
  preBsw: number | null
  /** Faixa estimada da vazão ao reativar (bbl/dia): pessimista, provável, otimista. */
  low: number
  probable: number
  high: number
  revenueLow: number
  revenueYear: number
  revenueHigh: number
  confidence: IdleConfidence
  confidenceReasons: string[]
  /** Vizinhos produzindo no último mês (até 20, os mais parecidos). */
  peers: number
  sameFormationPeers: number
  peerMedianRate: number | null
  /** Ordena a lista: receita provável × peso da confiança (1 alta, 0,75 média, 0,5 baixa). */
  score: number
  /** O poço também está na fila de investigação da operadora (todo poço da camada "com histórico"). */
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

export interface IdleDriver {
  key: string
  label: string
  /** Efeito na razão de retorno, em log: positivo puxa a estimativa para cima. */
  weight: number
}

export interface IdleSeriesPoint {
  period: string
  petroleum: number
  water: number
  uptime: number
  rate: number | null
}

export interface IdleDetail extends IdleItem {
  latitude: number | null
  longitude: number | null
  depth: number | null
  formation: string
  category: string
  reclassification: string
  /** Razão de retorno estimada (vazão provável ÷ vazão antes de parar); null na camada "só cadastro". */
  factor: number | null
  /** De onde veio a estimativa: modelo, referência (mediana das razões) ou vizinhos (camada "só cadastro"). */
  method: 'model' | 'baseline' | 'neighbors'
  signals: StopSignal[]
  drivers: IdleDriver[]
  neighbors: IdleNeighbor[]
  series: IdleSeriesPoint[]
}

export interface IdleEvaluation {
  /** Casos de poço que voltou a produzir usados no treino final. */
  samples: number
  trainSamples: number
  testSamples: number
  /** Meses de volta usados no teste (os últimos do banco). */
  testedOn: string[]
  /** Erro típico (mediana do erro) da vazão na volta, em fração: 0,45 = erra 45% para mais ou para menos. */
  modelError: number | null
  baselineError: number | null
  /** true quando o modelo errou menos que a referência no teste e é ele que estima. */
  usesModel: boolean
  /** Razão de retorno da referência (mediana dos casos). */
  baselineFactor: number
  /** Multiplicadores da faixa: pessimista = provável × bandLow; otimista = provável × bandHigh. */
  bandLow: number
  bandHigh: number
  /** Fração dos casos de teste dentro da faixa (esperado: cerca de 60%). */
  coverage: number | null
  ready: boolean
  /**
   * Fração do tempo que um poço operando fica produzindo: média dos poços produzindo no mês de referência. A vazão é
   * por dia produzido; a receita por ano é vazão × 365 × esta fração × preço do barril.
   */
  uptime: number
}

export interface IdleLayerTotals {
  wells: number
  probable: number
  revenueYear: number
}

export interface IdleMeta {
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
