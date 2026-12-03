import { Router } from 'express'
import { z } from 'zod'
import type { Logger } from '../../shared/logger.ts'
import { rateLimit } from '../../shared/rate-limit.ts'
import { filterTextSchema, parseInput } from '../../shared/validation.ts'
import { HELP_MESSAGES } from './help.messages.ts'
import { MAX_HISTORY_ANSWER_CHARS, MAX_HISTORY_TURNS, MAX_QUESTION_CHARS } from './help.prompt.ts'
import type { HelpEvent, HelpService } from './help.service.ts'

const askSchema = z.strictObject({
  question: z.string().trim().min(1, 'Escreva uma pergunta.').max(MAX_QUESTION_CHARS, `No máximo ${MAX_QUESTION_CHARS} caracteres.`),
  operator: filterTextSchema.optional(),
  field: filterTextSchema.optional(),
  history: z
    .array(
      z.strictObject({
        question: z.string().max(MAX_QUESTION_CHARS),
        // Respostas maiores são aceitas e cortadas: o histórico é só contexto.
        answer: z.string().max(20_000).transform((s) => s.slice(0, MAX_HISTORY_ANSWER_CHARS)),
      }),
    )
    .max(20)
    .default([])
    .transform((h) => h.slice(-MAX_HISTORY_TURNS)),
})

export const ASK_RATE_LIMIT = { limit: 10, windowMs: 60_000 }

export function helpRoutes(service: HelpService, logger: Logger, limit = ASK_RATE_LIMIT): Router {
  const router = Router()

  /** Dataset da ajuda (perguntas prontas, com {parâmetros} para o frontend preencher) e as perguntas iniciais. */
  router.get('/help/topics', (_req, res) => {
    res.json(service.topics())
  })

  /**
   * Pergunta livre. Responde em Server-Sent Events: topic | start → delta… | refusal | unavailable | error, e sempre done.
   * Erros de validação e o limite de requisições (429 + Retry-After) saem antes do stream, em JSON.
   */
  router.post('/help/ask', rateLimit({ ...limit, message: HELP_MESSAGES.rateLimited }), async (req, res) => {
    const input = parseInput(askSchema, req.body ?? {})
    const controller = new AbortController()
    res.on('close', () => controller.abort())

    res.status(200).set({
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      // Sem buffer em proxies (nginx), para o texto chegar enquanto é gerado.
      'x-accel-buffering': 'no',
    })
    res.flushHeaders()
    const send = (ev: HelpEvent) => {
      if (res.writableEnded || controller.signal.aborted) return
      const { type, ...data } = ev
      res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`)
    }

    try {
      for await (const ev of service.ask(input, controller.signal)) send(ev)
    } catch (err) {
      logger.error('ajuda: erro inesperado', err)
      send({ type: 'error', code: 'PROVIDER_ERROR', message: HELP_MESSAGES.unavailable })
      send({ type: 'done' })
    }
    res.end()
  })

  return router
}
