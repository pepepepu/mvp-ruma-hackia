import { ApiError, apiUrl } from './client'

export type DossierAudience = 'operator' | 'buyer'

export interface DossierInput {
  wellId?: string
  operator?: string
  field?: string
  basin?: string
  audience: DossierAudience
}

/** Eventos de POST /api/v1/idle/dossier, na ordem em que chegam. Sempre termina em `done`. */
export type DossierEvent =
  | { type: 'start'; source: 'ia' | 'modelo'; cached: boolean }
  | { type: 'delta'; text: string }
  /** O provedor falhou no meio: troque tudo o que chegou por este texto. */
  | { type: 'replace'; text: string; source: 'modelo'; notice: string }
  | { type: 'done' }

/** Pede o dossiê e entrega cada evento do stream a `onEvent`. */
export async function streamDossier(input: DossierInput, onEvent: (ev: DossierEvent) => void, signal: AbortSignal): Promise<void> {
  let res: Response
  try {
    res = await fetch(apiUrl('/api/v1/idle/dossier'), {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
      body: JSON.stringify(input),
      signal,
    })
  } catch (err) {
    if (signal.aborted) throw err
    throw new ApiError(0, 'NETWORK', 'Não foi possível falar com o servidor do Ruma.')
  }
  if (!res.ok || !res.body) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null
    throw new ApiError(res.status, 'DOSSIER', body?.error?.message ?? `Erro ${res.status} no servidor.`)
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
      if (type && data) onEvent({ type, ...JSON.parse(data) } as DossierEvent)
    }
    if (done) break
  }
}
