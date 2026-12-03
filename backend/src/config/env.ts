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

export const LLM_PROVIDERS = ['gemini', 'openai-compatible', 'none'] as const
export type LlmProviderName = (typeof LLM_PROVIDERS)[number]

export interface LlmConfig {
  provider: LlmProviderName
  model: string
  apiKey: string
  baseUrl: string
  timeoutMs: number
}

export interface Env {
  port: number
  databasePath: string
  dataDir: string
  seedOnStart: boolean
  corsOrigin: string
  llm: LlmConfig
  /** Grava o texto das perguntas da ajuda no log. Desligado por padrão: perguntas podem conter dados da operação. */
  helpLogQuestions: boolean
}

function toProvider(raw: string | undefined): LlmProviderName {
  const p = (raw ?? '').trim().toLowerCase() || 'gemini'
  if (!(LLM_PROVIDERS as readonly string[]).includes(p)) throw new Error(`LLM_PROVIDER inválido: ${raw}. Use ${LLM_PROVIDERS.join(', ')}.`)
  return p as LlmProviderName
}

function toTimeout(raw: string | undefined, fallback: number): number {
  const ms = Number(raw?.trim() || fallback)
  if (!Number.isInteger(ms) || ms < 1000 || ms > 120_000) throw new Error(`LLM_TIMEOUT_MS inválido: ${raw}. Use de 1000 a 120000.`)
  return ms
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  return {
    port: toPort(source.PORT, 3333),
    databasePath: resolveFromRoot(source.DATABASE_PATH || 'data/ruma.sqlite'),
    dataDir: resolveFromRoot(source.DATA_DIR || '../dadosPublicosPocos'),
    seedOnStart: toBool(source.SEED_ON_START, true),
    corsOrigin: source.CORS_ORIGIN || '*',
    llm: {
      provider: toProvider(source.LLM_PROVIDER),
      model: source.LLM_MODEL?.trim() || 'gemini-3.8-flash',
      apiKey: source.LLM_API_KEY?.trim() ?? '',
      baseUrl: source.LLM_BASE_URL?.trim() ?? '',
      timeoutMs: toTimeout(source.LLM_TIMEOUT_MS, 20_000),
    },
    helpLogQuestions: toBool(source.HELP_LOG_QUESTIONS, false),
  }
}
