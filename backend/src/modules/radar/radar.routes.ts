import express, { Router } from 'express'
import { z } from 'zod'
import type { Database } from '../../database/connection.ts'
import { HttpError } from '../../shared/http-error.ts'
import { filterTextSchema, parseInput } from '../../shared/validation.ts'
import { importLocations } from '../locations/locations.repository.ts'
import type { createMapService } from '../map/map.service.ts'
import { queueScopeSchema, wellIdParamsSchema } from '../queue/queue.schemas.ts'
import type { RadarService } from './radar.service.ts'

const radarListSchema = z.strictObject({
  operator: filterTextSchema,
  field: filterTextSchema.optional(),
  level: z.enum(['alta', 'média', 'baixa']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(20),
})

const uploadQuerySchema = z.strictObject({
  fileName: z.string().trim().min(1).max(200).regex(/^[^/\\]+$/, 'Informe só o nome do arquivo, sem pastas.').default('pocos.csv'),
})

export function radarRoutes(db: Database, radar: RadarService, map: ReturnType<typeof createMapService>): Router {
  const router = Router()

  router.get('/radar', (req, res) => {
    res.json(radar.list(parseInput(radarListSchema, req.query)))
  })

  router.get('/radar/wells/:wellId', (req, res) => {
    const { wellId } = parseInput(wellIdParamsSchema, req.params)
    res.json(radar.well(wellId))
  })

  router.get('/trend', (req, res) => {
    res.json(map.trend(parseInput(queueScopeSchema, req.query)))
  })

  router.get('/map', (req, res) => {
    res.json(map.map(parseInput(queueScopeSchema, req.query)))
  })

  router.post('/locations', express.raw({ type: () => true, limit: '80mb' }), (req, res) => {
    const { fileName } = parseInput(uploadQuerySchema, req.query)
    const body: unknown = req.body
    if (!(body instanceof Uint8Array) || !body.length) throw HttpError.badRequest('Envie o conteúdo do CSV no corpo da requisição.')
    let result
    try {
      result = importLocations(db, fileName, body)
    } catch (err) {
      throw HttpError.unprocessable(err instanceof Error ? err.message : 'Arquivo inválido.')
    }
    res.status(result.status === 'imported' ? 201 : 200).json(result)
  })

  return router
}
