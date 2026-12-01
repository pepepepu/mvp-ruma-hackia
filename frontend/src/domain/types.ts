/** Tipos do domínio usados na interface. Os formatos que vêm da API estão em src/api/types.ts. */

/** Um mês de um poço, como lido do CSV da ANP (prévia da importação). */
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

/** Poço lido do CSV da ANP (prévia da importação, antes de enviar ao servidor). */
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

/** Escopo da fila escolhido pelo usuário. Fica salvo só neste navegador. */
export interface Settings {
  operator: string
  field: string
}

export type AlertState = 'Investigar' | 'Observar' | 'Pode esperar' | 'Sem referência'
export type DecisionStatus = 'Visita marcada' | 'Visitado' | 'Descartado'
export type Status = AlertState | DecisionStatus

export const STATUSES: Status[] = ['Investigar', 'Observar', 'Pode esperar', 'Sem referência', 'Visita marcada', 'Visitado', 'Descartado']

export type ReasonKind = 'stopped' | 'downtime' | 'drop' | 'water' | 'trend' | 'confidence'

export interface Reason {
  kind: ReasonKind
  tone: 'amber' | 'primary' | 'neutral'
  text: string
}
