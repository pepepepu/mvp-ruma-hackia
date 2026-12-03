/**
 * Ponto de entrada: abre o banco, roda as migrações, faz a carga dos CSVs e sobe a API.
 * `npm run dev` (com recarga) ou `npm start`.
 */
import { createAppWithServices } from './app.ts'
import { loadEnv } from './config/env.ts'
import { createLlmProvider } from './llm/llm.factory.ts'
import { openDatabase } from './database/connection.ts'
import { seedFromDirectory } from './seed/importer.ts'
import { seedLocations } from './modules/locations/locations.repository.ts'
import { logger } from './shared/logger.ts'

const env = loadEnv()

logger.info(`Banco SQLite: ${env.databasePath}`)
const db = openDatabase(env.databasePath)

if (env.seedOnStart) {
  logger.info(`Carga inicial a partir de ${env.dataDir}`)
  seedFromDirectory(db, env.dataDir, logger)
  seedLocations(db, env.dataDir, logger)
} else logger.info('Carga inicial desligada (SEED_ON_START=false).')

const llm = createLlmProvider(env.llm)
if (llm) logger.info(`Assistente da ajuda: ${llm.name} · ${llm.model}`)
else logger.info('Assistente da ajuda desligado (sem LLM_API_KEY ou LLM_PROVIDER=none): a ajuda responde só com o manual.')

const { app, warm } = createAppWithServices({
  db,
  corsOrigin: env.corsOrigin,
  logger,
  llm,
  llmTimeoutMs: env.llm.timeoutMs,
  helpLogQuestions: env.helpLogQuestions,
})
const server = app.listen(env.port, () => {
  logger.info(`API no ar em http://localhost:${env.port} · documentação em http://localhost:${env.port}/docs`)
  setImmediate(() => {
    const started = performance.now()
    warm()
    logger.info(`Radar do próximo mês e poços parados prontos (${Math.round(performance.now() - started)} ms)`)
  })
})

function shutdown(signal: string) {
  logger.info(`${signal} recebido, encerrando…`)
  server.close(() => {
    db.close()
    process.exit(0)
  })
  setTimeout(() => process.exit(1), 5000).unref()
}
process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
