import type { HelpTopic } from '../domain/help'
import { ApiError, apiUrl, request } from './client'

export const getHelpTopics = (signal?: AbortSignal) => request<{ data: HelpTopic[]; starters: string[] }>('/api/v1/help/topics', { signal })

export interface HelpHistoryTurn {
  question: string
  answer: string
}

export interface AskHelpInput {
  question: string
  history: HelpHistoryTurn[]
  operator?: string
  field?: string
}

/** Eventos do backend (POST /api/v1/help/ask), na ordem em que chegam. Sempre termina em `done`. */
export type HelpStreamEvent =
  | { type: 'topic'; topicId: string }
  | { type: 'start'; source: 'ia' }
  | { type: 'delta'; text: string }
  | { type: 'refusal'; reason: 'fora_de_contexto' | 'sem_dados' | 'sem_operadora'; message: string }
  | { type: 'unavailable' }
  | { type: 'error'; code: string; message: string }
  | { type: 'done' }

/** Falha antes do stream começar. `retryAfter` (s) vem do 429. */
export class HelpRequestError extends Error {
  readonly retryAfter: number | null
  constructor(message: string, retryAfter: number | null = null) {
    super(message)
    this.name = 'HelpRequestError'
    this.retryAfter = retryAfter
  }
}

/** Pergunta à ajuda e entrega cada evento do stream a `onEvent`. */
export async function askHelp(input: AskHelpInput, onEvent: (ev: HelpStreamEvent) => void, signal: AbortSignal): Promise<void> {
  let res: Response
  try {
    res = await fetch(apiUrl('/api/v1/help/ask'), {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
      body: JSON.stringify({ ...input, operator: input.operator || undefined, field: input.field || undefined }),
      signal,
    })
  } catch (err) {
    if (signal.aborted) throw err
    throw new HelpRequestError('offline')
  }
  if (!res.ok || !res.body) {
    const retry = Number(res.headers.get('retry-after'))
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null
    if (res.status === 429) throw new HelpRequestError(body?.error?.message ?? 'rate-limited', retry > 0 ? retry : null)
    throw new ApiError(res.status, 'HELP', body?.error?.message ?? `Erro ${res.status}`)
  }

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (value) buffer += value
    let end: number
    while ((end = buffer.indexOf('\n\n')) >= 0) {
      const block = buffer.slice(0, end)
      buffer = buffer.slice(end + 2)
      const type = /^event: (.+)$/m.exec(block)?.[1]
      const data = /^data: (.+)$/m.exec(block)?.[1]
      if (type && data) onEvent({ type, ...JSON.parse(data) } as HelpStreamEvent)
    }
    if (done) break
  }
}
