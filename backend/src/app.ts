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
import { createMapService } from './modules/map/map.service.ts'
import { createHelpService } from './modules/help/help.service.ts'
import { ASK_RATE_LIMIT, helpRoutes } from './modules/help/help.routes.ts'
import { createParametersRepository } from './modules/parameters/parameters.repository.ts'
import { createRadarService } from './modules/radar/radar.service.ts'
import { radarRoutes } from './modules/radar/radar.routes.ts'
import { createIdleService } from './modules/idle/idle.service.ts'
import { createDossierWriter } from './modules/idle/idle.dossier.ts'
import { DOSSIER_RATE_LIMIT, idleRoutes } from './modules/idle/idle.routes.ts'
import type { LlmProvider } from './llm/llm.types.ts'
import { logger as defaultLogger, type Logger } from './shared/logger.ts'
import { errorHandler, notFound, requestLogger } from './shared/middlewares.ts'

export interface AppOptions {
  db: Database
  corsOrigin?: string
  logger?: Logger
  /** Provedor de IA da ajuda; null/ausente = ajuda só com o manual. */
  llm?: LlmProvider | null
  llmTimeoutMs?: number
  helpLogQuestions?: boolean
  helpRateLimit?: { limit: number; windowMs: number }
  dossierRateLimit?: { limit: number; windowMs: number }
}

/** Monta o app Express sem abrir porta, para poder ser usado tanto pelo servidor quanto pelos testes. */
export function createApp(options: AppOptions): Express {
  return createAppWithServices(options).app
}

export function createAppWithServices({
  db,
  corsOrigin = '*',
  logger = defaultLogger,
  llm = null,
  llmTimeoutMs = 20_000,
  helpLogQuestions = false,
  helpRateLimit = ASK_RATE_LIMIT,
  dossierRateLimit = DOSSIER_RATE_LIMIT,
}: AppOptions): { app: Express; warm: () => void } {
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
  const radar = createRadarService(db)
  const map = createMapService(db, queue, radar)
  const paramsRepo = createParametersRepository(db)
  const idle = createIdleService(db)
  const dossier = createDossierWriter({ llm, timeoutMs: llmTimeoutMs, logger })
  const help = createHelpService({ queue, params: () => paramsRepo.read().values, llm, timeoutMs: llmTimeoutMs, logger, logQuestions: helpLogQuestions })
  app.use(
    '/api/v1',
    productionRoutes(db),
    importsRoutes(db),
    queueRoutes(queue),
    decisionsRoutes(db),
    parametersRoutes(db, queue),
    radarRoutes(db, radar, map),
    helpRoutes(help, logger, helpRateLimit),
    idleRoutes(idle, dossier, () => paramsRepo.read().values, logger, dossierRateLimit),
  )

  app.use(notFound)
  app.use(errorHandler(logger))
  return {
    app,
    warm: () => {
      radar.warm()
      idle.warm()
    },
  }
}
