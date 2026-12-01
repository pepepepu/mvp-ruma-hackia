import { Router } from 'express'
import { parseInput } from '../../shared/validation.ts'
import {
  fieldsQuerySchema,
  neighborsQuerySchema,
  queueListSchema,
  queueScopeSchema,
  wellIdParamsSchema,
} from './queue.schemas.ts'
import type { QueueService } from './queue.service.ts'

export function queueRoutes(service: QueueService): Router {
  const router = Router()

  router.get('/queue', (req, res) => {
    res.json(service.list(parseInput(queueListSchema, req.query)))
  })

  router.get('/queue/summary', (req, res) => {
    res.json(service.summary(parseInput(queueScopeSchema, req.query)))
  })

  router.get('/queue/wells', (req, res) => {
    res.json(service.wellOptions(parseInput(queueScopeSchema, req.query)))
  })

  router.get('/queue/wells/:wellId', (req, res) => {
    const { wellId } = parseInput(wellIdParamsSchema, req.params)
    res.json(service.detail(parseInput(queueScopeSchema, req.query), wellId))
  })

  router.get('/queue/export.csv', (req, res) => {
    const { fileName, content } = service.exportCsv(parseInput(queueScopeSchema, req.query))
    res
      .type('text/csv; charset=utf-8')
      .attachment(fileName)
      // BOM: o Excel só reconhece os acentos de um CSV UTF-8 com ele.
      .send('\uFEFF' + content)
  })

  router.get('/wells/:wellId/neighbors', (req, res) => {
    const { wellId } = parseInput(wellIdParamsSchema, req.params)
    const { page, pageSize } = parseInput(neighborsQuerySchema, req.query)
    res.json(service.neighbors(wellId, page, pageSize))
  })

  router.get('/fields', (req, res) => {
    res.json(service.fields(parseInput(fieldsQuerySchema, req.query).operator))
  })

  return router
}
