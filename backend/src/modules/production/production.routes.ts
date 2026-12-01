import { Router } from 'express'
import type { Database } from '../../database/connection.ts'
import { createProductionController } from './production.controller.ts'
import { createProductionRepository } from './production.repository.ts'

export function productionRoutes(db: Database): Router {
  const controller = createProductionController(createProductionRepository(db))
  const router = Router()
  router.get('/production', controller.listProduction)
  router.get('/wells/:wellId', controller.getWell)
  router.get('/periods', controller.listPeriods)
  router.get('/operators', controller.listOperators)
  return router
}
