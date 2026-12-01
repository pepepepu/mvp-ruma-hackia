/** `npm run seed`: executa só a carga dos CSVs, sem subir a API. */
import { loadEnv } from '../config/env.ts'
import { openDatabase } from '../database/connection.ts'
import { logger } from '../shared/logger.ts'
import { seedFromDirectory } from './importer.ts'

const env = loadEnv()
const db = openDatabase(env.databasePath)
logger.info(`Banco: ${env.databasePath}`)
logger.info(`Carga a partir de: ${env.dataDir}`)
const results = seedFromDirectory(db, env.dataDir, logger)
db.close()

const count = (s: string) => results.filter((r) => r.status === s).length
logger.info(`Fim da carga: ${count('imported')} importado(s), ${count('skipped')} ignorado(s), ${count('failed')} com falha.`)
if (count('failed')) process.exitCode = 1
