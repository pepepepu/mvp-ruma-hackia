import cors from 'cors'
import express, { type Express } from 'express'
import swaggerUi from 'swagger-ui-express'
import type { Database } from './database/connection.ts'
import { openApiDocument } from './docs/openapi.ts'
import { healthRoutes } from './modules/health/health.routes.ts'
import { importsRoutes } from './modules/imports/imports.routes.ts'
import { decisionsRoutes } from './modules/decisions/decisions.routes.ts'
import { parametersRoutes } from './modules/parameters/parameters.routes.ts'
import { productionRoutes } from './modules/production/production.routes.ts'
import { createQueueService } from './modules/queue/queue.service.ts'
import { queueRoutes } from './modules/queue/queue.routes.ts'
import { logger as defaultLogger, type Logger } from './shared/logger.ts'
import { errorHandler, notFound, requestLogger } from './shared/middlewares.ts'

export interface AppOptions {
  db: Database
  corsOrigin?: string
  logger?: Logger
}

/** Monta o app Express sem abrir porta, para poder ser usado tanto pelo servidor quanto pelos testes. */
export function createApp({ db, corsOrigin = '*', logger = defaultLogger }: AppOptions): Express {
  const app = express()
  app.disable('x-powered-by')
  app.use(cors({ origin: corsOrigin === '*' ? '*' : corsOrigin.split(',').map((s) => s.trim()) }))
  app.use(requestLogger(logger))

  app.get('/', (_req, res) => res.redirect('/docs'))
  app.get('/openapi.json', (_req, res) => res.json(openApiDocument))
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument, { customSiteTitle: 'Ruma API · Documentação' }))

  app.use(express.json({ limit: '16kb' }))
  app.use(healthRoutes(db))
  const queue = createQueueService(db)
  app.use('/api/v1', productionRoutes(db), importsRoutes(db), queueRoutes(queue), decisionsRoutes(db), parametersRoutes(db, queue))

  app.use(notFound)
  app.use(errorHandler(logger))
  return app
}
