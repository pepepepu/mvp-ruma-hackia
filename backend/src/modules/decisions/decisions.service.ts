import { HttpError } from '../../shared/http-error.ts'
import type { DecisionStatus } from '../queue/queue.engine.ts'
import type { DecisionsRepository } from './decisions.repository.ts'
import type { Decision } from './decisions.types.ts'

/** Decisões que exigem observação (RN-62). */
const NOTE_REQUIRED: DecisionStatus[] = ['Descartado', 'Visitado']

/**
 * Regras das decisões (docs/regras-de-negocio.md, seção "Decisões"):
 * - o poço precisa existir no banco;
 * - sem decisão, pode-se marcar visita ou descartar;
 * - "Visitado" só depois de "Visita marcada";
 * - com uma decisão registrada, é preciso reabrir o alerta (DELETE) antes de tomar outra.
 */
export function createDecisionsService(repo: DecisionsRepository) {
  return {
    list: () => repo.list(),

    decide(rawWellId: string, status: DecisionStatus, rawNote: string | undefined, now = new Date()): Decision {
      const wellId = repo.canonicalWellId(rawWellId)
      if (!wellId) throw HttpError.notFound(`Poço ${rawWellId} não encontrado.`)
      const note = (rawNote ?? '').trim()
      if (NOTE_REQUIRED.includes(status) && !note)
        throw HttpError.badRequest('Parâmetros inválidos.', [{ param: 'note', message: `A observação é obrigatória para "${status}".` }])

      const current = repo.find(wellId)
      if (status === 'Visitado' && current?.status !== 'Visita marcada')
        throw HttpError.conflict('Só é possível registrar a visita de um poço com visita marcada.')
      if (status !== 'Visitado' && current)
        throw HttpError.conflict(`O poço ${wellId} já está como "${current.status}". Reabra o alerta antes de tomar outra decisão.`)

      return repo.save({ wellId, status, note, period: repo.latestPeriod(), decidedAt: now.toISOString() })
    },

    /** Reabre o alerta. Idempotente: reabrir um poço sem decisão não é erro. */
    reopen(rawWellId: string): void {
      repo.remove(repo.canonicalWellId(rawWellId) ?? rawWellId)
    },
  }
}
