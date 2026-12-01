import { Router } from 'express'
import type { Database } from '../../database/connection.ts'
import { createImportsRepository } from './imports.repository.ts'

export function importsRoutes(db: Database): Router {
  const repo = createImportsRepository(db)
  const router = Router()
  router.get('/imports', (_req, res) => {
    res.json({ data: repo.listSourceFiles() })
  })
  return router
}
