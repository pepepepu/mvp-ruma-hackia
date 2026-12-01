import { Router } from 'express'
import type { Database } from '../../database/connection.ts'
import { createProductionRepository } from '../production/production.repository.ts'

const startedAt = Date.now()

export function healthRoutes(db: Database): Router {
  const production = createProductionRepository(db)
  const router = Router()
  router.get('/health', (_req, res) => {
    // Consultar o banco confirma que ele está aberto e legível; uma falha cai no error handler (500).
    res.json({
      status: 'ok',
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      database: production.stats(),
    })
  })
  return router
}
