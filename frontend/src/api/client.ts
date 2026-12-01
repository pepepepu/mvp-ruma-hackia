/**
 * Cliente HTTP do backend do Ruma.
 *
 * Em desenvolvimento, as chamadas vão para /api no próprio Vite, que repassa ao backend (proxy em vite.config.ts).
 * Em produção, defina VITE_API_URL com o endereço do backend (ex.: https://api.ruma.app).
 */
const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: { param: string; message: string }[]

  constructor(status: number, code: string, message: string, details?: { param: string; message: string }[]) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export type QueryParams = Record<string, string | number | boolean | null | undefined>

/** Monta a query string, ignorando valores vazios. */
export function buildQuery(params: QueryParams = {}): string {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') qs.set(k, String(v))
  const s = qs.toString()
  return s ? '?' + s : ''
}

export const apiUrl = (path: string, params?: QueryParams) => BASE + path + buildQuery(params)

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  params?: QueryParams
  json?: unknown
  body?: BodyInit
  contentType?: string
  signal?: AbortSignal
}

const OFFLINE =
  'Não foi possível falar com o servidor do Ruma. Confira se o backend está no ar (npm run dev na pasta backend/) e tente de novo.'

export async function request<T>(path: string, { method = 'GET', params, json, body, contentType, signal }: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' }
  if (json !== undefined) headers['content-type'] = 'application/json'
  else if (contentType) headers['content-type'] = contentType

  let res: Response
  try {
    res = await fetch(apiUrl(path, params), { method, headers, body: json !== undefined ? JSON.stringify(json) : body, signal })
  } catch (err) {
    if (signal?.aborted) throw err
    throw new ApiError(0, 'NETWORK', OFFLINE)
  }

  if (res.status === 204) return undefined as T
  const text = await res.text()
  let data: unknown = undefined
  try {
    data = text ? JSON.parse(text) : undefined
  } catch {
    // Resposta sem JSON (ex.: proxy do Vite sem backend): tratada abaixo.
  }
  if (!res.ok) {
    const e = (data as { error?: { code?: string; message?: string; details?: ApiError['details'] } } | undefined)?.error
    if (!e && res.status >= 500) throw new ApiError(res.status, 'NETWORK', OFFLINE)
    throw new ApiError(res.status, e?.code ?? 'HTTP_' + res.status, e?.message ?? `Erro ${res.status} no servidor.`, e?.details)
  }
  return data as T
}

/** Mensagem para mostrar ao usuário a partir de qualquer erro. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.details?.length ? `${err.message} ${err.details.map((d) => d.message).join(' ')}` : err.message
  return err instanceof Error ? err.message : String(err)
}

export const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError'
