import type { Database } from '../../database/connection.ts'
import { HttpError } from '../../shared/http-error.ts'
import { wellKey } from '../locations/locations.parser.ts'

/** Decisões sobre um poço parado (RN-88). Ficam na tabela `decisions` com kind = 'idle'. */
export const IDLE_DECISION_STATUSES = ['Avaliar reativação', 'Reativação proposta', 'Descartado'] as const
export type IdleDecisionStatus = (typeof IDLE_DECISION_STATUSES)[number]

export interface IdleDecision {
  wellId: string
  status: IdleDecisionStatus
  note: string
  period: string | null
  decidedAt: string
}

const toDecision = (r: Record<string, unknown>): IdleDecision => ({
  wellId: String(r.well_id),
  status: String(r.status) as IdleDecisionStatus,
  note: String(r.note),
  period: r.period ? String(r.period) : null,
  decidedAt: String(r.decided_at),
})

export function createIdleDecisions(db: Database) {
  const find = (wellId: string): IdleDecision | null => {
    const row = db.prepare("SELECT * FROM decisions WHERE well_id = ? AND kind = 'idle'").get(wellId)
    return row ? toDecision(row) : null
  }

  /**
   * Código do poço como o Ruma conhece: o da produção (sem diferenciar maiúsculas) ou, para poço só do cadastro,
   * o nome da Tabela de Poços da ANP. null se o poço não existe em nenhum dos dois.
   */
  function canonicalWellId(wellId: string): string | null {
    const prod = db.prepare('SELECT well_id FROM well_production WHERE well_id = ? COLLATE NOCASE LIMIT 1').get(wellId)
    if (prod) return String(prod.well_id)
    const reg = db.prepare('SELECT well_name FROM well_registry WHERE well_key = ?').get(wellKey(wellId))
    return reg ? String(reg.well_name) : null
  }

  return {
    map(): Map<string, IdleDecision> {
      const rows = db.prepare("SELECT * FROM decisions WHERE kind = 'idle' ORDER BY decided_at DESC").all()
      return new Map(rows.map((r) => [String(r.well_id), toDecision(r)]))
    },

    /**
     * - o poço precisa existir na produção ou no cadastro;
     * - "Descartado" exige o motivo;
     * - "Reativação proposta" pode vir direto ou depois de "Avaliar reativação";
     * - com outra decisão registrada, é preciso reabrir (DELETE) antes.
     */
    decide(rawWellId: string, status: IdleDecisionStatus, rawNote: string | undefined, now = new Date()): IdleDecision {
      const wellId = canonicalWellId(rawWellId)
      if (!wellId) throw HttpError.notFound(`Poço ${rawWellId} não encontrado.`)
      const note = (rawNote ?? '').trim()
      if (status === 'Descartado' && !note)
        throw HttpError.badRequest('Parâmetros inválidos.', [{ param: 'note', message: 'Informe o motivo do descarte.' }])
      const current = find(wellId)
      const advancing = status === 'Reativação proposta' && current?.status === 'Avaliar reativação'
      if (current && !advancing)
        throw HttpError.conflict(`O poço ${wellId} já está como "${current.status}". Reabra antes de tomar outra decisão.`)
      const period = db.prepare('SELECT MAX(period) AS p FROM well_production').get()?.p
      const decision: IdleDecision = { wellId, status, note, period: period ? String(period) : null, decidedAt: now.toISOString() }
      db.prepare(
        `INSERT INTO decisions (well_id, kind, status, note, period, decided_at) VALUES (?, 'idle', ?, ?, ?, ?)
         ON CONFLICT (well_id, kind) DO UPDATE SET status = excluded.status, note = excluded.note,
           period = excluded.period, decided_at = excluded.decided_at`,
      ).run(decision.wellId, decision.status, decision.note, decision.period, decision.decidedAt)
      return decision
    },

    /** Reabre. Idempotente. */
    reopen(rawWellId: string): void {
      const wellId = canonicalWellId(rawWellId) ?? rawWellId
      db.prepare("DELETE FROM decisions WHERE well_id = ? AND kind = 'idle'").run(wellId)
    },
  }
}

export type IdleDecisions = ReturnType<typeof createIdleDecisions>
