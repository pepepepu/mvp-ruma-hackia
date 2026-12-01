import { Router } from 'express'
import { z } from 'zod'
import type { Database } from '../../database/connection.ts'
import { filterTextSchema, parseInput } from '../../shared/validation.ts'
import type { QueueService } from '../queue/queue.service.ts'
import { createParametersRepository } from './parameters.repository.ts'
import { createParametersService, toEngineParams } from './parameters.service.ts'

const updateSchema = z.strictObject({ values: z.record(z.string(), z.unknown()) })
const simulateSchema = z.strictObject({
  operator: filterTextSchema,
  field: filterTextSchema.optional(),
  values: z.record(z.string(), z.unknown()).default({}),
})

export function parametersRoutes(db: Database, queue: QueueService): Router {
  const service = createParametersService(createParametersRepository(db))
  const router = Router()

  router.get('/parameters', (_req, res) => {
    res.json(service.get())
  })

  /** Salva as alterações enviadas em `values` (só as chaves que mudam). Vale para toda a equipe na hora. */
  router.put('/parameters', (req, res) => {
    const { values } = parseInput(updateSchema, req.body ?? {})
    res.json(service.update(values))
  })

  /** Volta todos os parâmetros ao padrão. */
  router.delete('/parameters', (_req, res) => {
    res.json(service.reset())
  })

  /** Mostra quantos poços iriam para cada alerta com os valores em teste, sem salvar. */
  router.post('/parameters/simulate', (req, res) => {
    const body = parseInput(simulateSchema, req.body ?? {})
    const { values } = service.merge(body.values)
    res.json(queue.simulate({ operator: body.operator, field: body.field }, toEngineParams(values)))
  })

  return router
}
