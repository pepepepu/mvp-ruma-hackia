import type { DecisionStatus } from '../queue/queue.engine.ts'

export interface Decision {
  wellId: string
  status: DecisionStatus
  note: string
  /** Mês da fila quando a decisão foi tomada. */
  period: string | null
  decidedAt: string
}
