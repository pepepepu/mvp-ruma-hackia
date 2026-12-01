import path from 'node:path'

/** Pasta backend/: caminhos relativos das variáveis de ambiente partem daqui, não da pasta onde o comando rodou. */
export const BACKEND_ROOT = path.resolve(import.meta.dirname, '..', '..')

function toBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === '') return fallback
  return ['1', 'true', 'yes', 'sim'].includes(raw.trim().toLowerCase())
}

function toPort(raw: string | undefined, fallback: number): number {
  const port = Number(raw ?? fallback)
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`PORT inválida: ${raw}`)
  return port
}

const resolveFromRoot = (p: string) => (p === ':memory:' ? p : path.resolve(BACKEND_ROOT, p))

export interface Env {
  port: number
  databasePath: string
  dataDir: string
  seedOnStart: boolean
  corsOrigin: string
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  return {
    port: toPort(source.PORT, 3333),
    databasePath: resolveFromRoot(source.DATABASE_PATH || 'data/ruma.sqlite'),
    dataDir: resolveFromRoot(source.DATA_DIR || '../dadosPublicosPocos'),
    seedOnStart: toBool(source.SEED_ON_START, true),
    corsOrigin: source.CORS_ORIGIN || '*',
  }
}
