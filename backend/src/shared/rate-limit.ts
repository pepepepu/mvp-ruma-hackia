import type { RequestHandler } from 'express'
import { HttpError } from './http-error.ts'

export interface RateLimitOptions {
  /** Requisições aceitas por janela, por IP. */
  limit: number
  windowMs: number
  message: string
  now?: () => number
}

/**
 * Limite simples por IP em janela fixa, em memória (uma instância do backend).
 * Ao estourar, responde 429 com Retry-After em segundos.
 */
export function rateLimit({ limit, windowMs, message, now = Date.now }: RateLimitOptions): RequestHandler {
  const hits = new Map<string, { start: number; count: number }>()
  return (req, res, next) => {
    const t = now()
    if (hits.size > 10_000) for (const [k, v] of hits) if (t - v.start >= windowMs) hits.delete(k)
    const key = req.ip ?? req.socket.remoteAddress ?? 'desconhecido'
    let entry = hits.get(key)
    if (!entry || t - entry.start >= windowMs) {
      entry = { start: t, count: 0 }
      hits.set(key, entry)
    }
    entry.count++
    if (entry.count > limit) {
      const retryAfter = Math.max(1, Math.ceil((entry.start + windowMs - t) / 1000))
      res.setHeader('Retry-After', String(retryAfter))
      next(new HttpError(429, 'RATE_LIMITED', message, { retryAfter }))
      return
    }
    next()
  }
}
