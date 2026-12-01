import { Router } from 'express'
import { z } from 'zod'
import type { Database } from '../../database/connection.ts'
import { filterTextSchema, parseInput } from '../../shared/validation.ts'
import { DECISION_STATUSES } from '../queue/queue.engine.ts'
import { createDecisionsRepository } from './decisions.repository.ts'
import { createDecisionsService } from './decisions.service.ts'

const paramsSchema = z.object({ wellId: filterTextSchema })
const bodySchema = z.strictObject({
  status: z.enum(DECISION_STATUSES, { error: `Use um destes: ${DECISION_STATUSES.join(', ')}.` }),
  note: z.string().max(500, 'A observação tem no máximo 500 caracteres.').optional(),
})

export function decisionsRoutes(db: Database): Router {
  const service = createDecisionsService(createDecisionsRepository(db))
  const router = Router()

  router.get('/decisions', (_req, res) => {
    res.json({ data: service.list() })
  })

  router.put('/decisions/:wellId', (req, res) => {
    const { wellId } = parseInput(paramsSchema, req.params)
    const body = parseInput(bodySchema, req.body ?? {})
    res.json(service.decide(wellId, body.status, body.note))
  })

  router.delete('/decisions/:wellId', (req, res) => {
    const { wellId } = parseInput(paramsSchema, req.params)
    service.reopen(wellId)
    res.status(204).end()
  })

  return router
}
