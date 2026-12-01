export interface MonthRecord {
  oil: number
  condensate: number
  petroleum: number
  gasAssoc: number
  gasNonAssoc: number
  gasTotal: number
  water: number
  hours: number
}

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

export interface ImportedFile {
  name: string
  period: string
  rows: number
  wells: number
  importedAt: string
}

export interface AnpBase {
  wells: AnpWell[]
  periods: string[]
  files: ImportedFile[]
  updatedAt: string
}

export interface Settings {
  operator: string
  field: string
}

export type AlertState = 'Investigar' | 'Observar' | 'Pode esperar'
export type DecisionStatus = 'Visita marcada' | 'Visitado' | 'Descartado'
export type Status = AlertState | DecisionStatus

export const STATUSES: Status[] = ['Investigar', 'Observar', 'Pode esperar', 'Visita marcada', 'Visitado', 'Descartado']

export interface Decision {
  status: DecisionStatus
  note: string
  period?: string
  at?: string
}

export type Decisions = Record<string, Decision>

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
