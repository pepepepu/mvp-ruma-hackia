import { Router } from 'express'
import { z } from 'zod'
import type { Logger } from '../../shared/logger.ts'
import { rateLimit } from '../../shared/rate-limit.ts'
import { filterTextSchema, parseInput } from '../../shared/validation.ts'
import type { ParamValues } from '../parameters/parameters.definitions.ts'
import { IDLE_DECISION_STATUSES } from './idle.decisions.ts'
import { areaFacts, areaTemplate, wellFacts, wellTemplate, type DossierEvent, type createDossierWriter } from './idle.dossier.ts'
import type { IdleScope, IdleService } from './idle.service.ts'

const scope = {
  operator: filterTextSchema.optional(),
  field: filterTextSchema.optional(),
  basin: filterTextSchema.optional(),
}

const listSchema = z.strictObject({
  ...scope,
  layer: z.enum(['history', 'registry'], { error: 'Use um destes: history, registry.' }).default('history'),
  status: z.enum(['active', 'discarded', 'all'], { error: 'Use um destes: active, discarded, all.' }).default('active'),
  confidence: z.enum(['alta', 'média', 'baixa'], { error: 'Use um destes: alta, média, baixa.' }).optional(),
  search: z.string().trim().max(120).optional(),
  sort: z.enum(['score', 'revenue', 'idle'], { error: 'Use um destes: score, revenue, idle.' }).default('score'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(20),
})

const idsSchema = z.strictObject({ operator: filterTextSchema })
const wellParams = z.object({ wellId: filterTextSchema })
const decisionBody = z.strictObject({
  status: z.enum(IDLE_DECISION_STATUSES, { error: `Use um destes: ${IDLE_DECISION_STATUSES.join(', ')}.` }),
  note: z.string().max(500, 'A observação tem no máximo 500 caracteres.').optional(),
})
const dossierBody = z
  .strictObject({
    ...scope,
    wellId: filterTextSchema.optional(),
    audience: z.enum(['operator', 'buyer'], { error: 'Use um destes: operator, buyer.' }).default('operator'),
  })
  .refine((b) => !!b.wellId !== !!(b.operator || b.field || b.basin), { message: 'Informe o poço (wellId) ou o escopo (operator, field ou basin), não os dois.', path: ['wellId'] })

export const DOSSIER_RATE_LIMIT = { limit: 10, windowMs: 60_000 }

const scopeLabel = (s: IdleScope) =>
  [s.operator, s.field ? `campo ${s.field}` : '', s.basin ? `bacia ${s.basin}` : ''].filter(Boolean).join(' · ')

export function idleRoutes(
  service: IdleService,
  writer: ReturnType<typeof createDossierWriter>,
  params: () => ParamValues,
  logger: Logger,
  limit = DOSSIER_RATE_LIMIT,
): Router {
  const router = Router()

  router.get('/idle', (req, res) => {
    res.json(service.list(parseInput(listSchema, req.query)))
  })

  router.get('/idle/areas', (_req, res) => {
    res.json(service.areas())
  })

  router.get('/idle/ids', (req, res) => {
    res.json({ data: service.ids(parseInput(idsSchema, req.query).operator) })
  })

  router.get('/idle/wells/:wellId', (req, res) => {
    res.json(service.detail(parseInput(wellParams, req.params).wellId))
  })

  router.put('/idle/decisions/:wellId', (req, res) => {
    const { wellId } = parseInput(wellParams, req.params)
    const body = parseInput(decisionBody, req.body ?? {})
    res.json(service.decisions.decide(wellId, body.status, body.note))
  })

  router.delete('/idle/decisions/:wellId', (req, res) => {
    service.decisions.reopen(parseInput(wellParams, req.params).wellId)
    res.status(204).end()
  })

  /**
   * Dossiê de um poço (wellId) ou de um escopo (operator, field, basin), em Server-Sent Events:
   * start → delta… (ou replace, se o provedor falhar no meio) → done.
   */
  router.post('/idle/dossier', rateLimit({ ...limit, message: 'Muitos dossiês em pouco tempo. Aguarde um minuto e tente de novo.' }), async (req, res) => {
    const input = parseInput(dossierBody, req.body ?? {})
    const price = params().barrelPrice
    let facts: string
    let fallback: string
    let kind: 'well' | 'area'
    if (input.wellId) {
      const d = service.detail(input.wellId)
      const ev = service.evaluation()
      facts = wellFacts(d, ev, price)
      fallback = wellTemplate(d, ev, price, input.audience, service.period())
      kind = 'well'
    } else {
      const s = { operator: input.operator, field: input.field, basin: input.basin }
      const a = service.area(s)
      const area = { ...a, label: scopeLabel(s) }
      facts = areaFacts(area, price)
      fallback = areaTemplate(area, price, input.audience)
      kind = 'area'
    }

    const controller = new AbortController()
    res.on('close', () => controller.abort())
    res.status(200).set({
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    })
    res.flushHeaders()
    const send = (ev: DossierEvent) => {
      if (res.writableEnded || controller.signal.aborted) return
      const { type, ...data } = ev
      res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`)
    }
    try {
      for await (const ev of writer.write(kind, input.audience, facts, fallback, controller.signal)) send(ev)
    } catch (err) {
      logger.error('dossiê: erro inesperado', err)
      send({ type: 'replace', text: fallback, source: 'modelo', notice: 'O assistente de IA está indisponível. Este é o dossiê padrão, com os mesmos números.' })
      send({ type: 'done' })
    }
    res.end()
  })

  return router
}
