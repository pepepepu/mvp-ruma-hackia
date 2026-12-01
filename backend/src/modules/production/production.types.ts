/** Formatos de resposta da API. Os nomes e unidades estão descritos em docs/endpoints.md. */

/** Dados cadastrais do poço como a ANP publicou naquele mês. */
export interface WellInfo {
  wellId: string
  wellOperatorName: string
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
}

/** Volumes médios diários do mês e horas produzidas, como na ANP, mais as métricas derivadas. */
export interface MonthlyVolumes {
  period: string
  oil: number
  condensate: number
  petroleum: number
  gasAssoc: number
  gasNonAssoc: number
  gasTotal: number
  gasRoyalties: number
  water: number
  hours: number
  bsw: number | null
  uptime: number
}

export interface ProductionRecord extends WellInfo, MonthlyVolumes {
  sourceRows: number
  sourceFile: string
}

export interface Page<T> {
  data: T[]
  meta: { page: number; pageSize: number; total: number; totalPages: number; period: string | null }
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

export interface WellHistoryEntry extends MonthlyVolumes {
  operator: string
  field: string
}

export interface WellDetail {
  well: WellInfo
  firstPeriod: string
  lastPeriod: string
  history: WellHistoryEntry[]
}
