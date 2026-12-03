import type { Database } from '../../database/connection.ts'
import type { DecisionStatus } from '../queue/queue.engine.ts'
import type { Decision } from './decisions.types.ts'

const toDecision = (r: Record<string, unknown>): Decision => ({
  wellId: String(r.well_id),
  status: String(r.status) as DecisionStatus,
  note: String(r.note),
  period: r.period ? String(r.period) : null,
  decidedAt: String(r.decided_at),
})

/**
 * Decisões da fila de investigação (kind = 'queue'). As decisões dos poços parados (kind = 'idle') ficam na
 * mesma tabela e são lidas por modules/idle/idle.decisions.ts.
 */
export function createDecisionsRepository(db: Database) {
  return {
    list(): Decision[] {
      return db.prepare("SELECT * FROM decisions WHERE kind = 'queue' ORDER BY decided_at DESC").all().map(toDecision)
    },

    /** Mapa poço → decisão, usado para sobrepor a situação na fila. */
    map(): Map<string, Decision> {
      return new Map(this.list().map((d) => [d.wellId, d]))
    },

    find(wellId: string): Decision | null {
      const row = db.prepare("SELECT * FROM decisions WHERE well_id = ? AND kind = 'queue'").get(wellId)
      return row ? toDecision(row) : null
    },

    save(d: Decision): Decision {
      db.prepare(
        `INSERT INTO decisions (well_id, kind, status, note, period, decided_at) VALUES (?, 'queue', ?, ?, ?, ?)
         ON CONFLICT (well_id, kind) DO UPDATE SET status = excluded.status, note = excluded.note,
           period = excluded.period, decided_at = excluded.decided_at`,
      ).run(d.wellId, d.status, d.note, d.period, d.decidedAt)
      return d
    },

    remove(wellId: string): boolean {
      return Number(db.prepare("DELETE FROM decisions WHERE well_id = ? AND kind = 'queue'").run(wellId).changes) > 0
    },

    /** Código do poço como está no banco (a busca não diferencia maiúsculas); null se o poço não existe. */
    canonicalWellId(wellId: string): string | null {
      const row = db.prepare('SELECT well_id FROM well_production WHERE well_id = ? COLLATE NOCASE LIMIT 1').get(wellId)
      return row ? String(row.well_id) : null
    },

    latestPeriod(): string | null {
      const row = db.prepare('SELECT MAX(period) AS p FROM well_production').get()
      return row?.p ? String(row.p) : null
    },
  }
}

export type DecisionsRepository = ReturnType<typeof createDecisionsRepository>
