import { z } from 'zod'
import { filterTextSchema } from '../../shared/validation.ts'
import { STATUSES } from './queue.engine.ts'

/** Escopo da fila: a operadora e, opcionalmente, um campo. Define quais poços entram e a posição de cada um. */
const scope = {
  operator: filterTextSchema,
  field: filterTextSchema.optional(),
}

const page = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(20),
}

export const STATUS_FILTERS = ['all', 'priority', 'decided', ...STATUSES] as const
export type StatusFilter = (typeof STATUS_FILTERS)[number]

/** GET /api/v1/queue */
export const queueListSchema = z.strictObject({
  ...scope,
  ...page,
  status: z.enum(STATUS_FILTERS, { error: `Use um destes: ${STATUS_FILTERS.join(', ')}.` }).default('all'),
  search: z.string().trim().max(120).optional(),
  filterField: filterTextSchema.optional(),
  sort: z.enum(['loss', 'dev'], { error: 'Use um destes: loss, dev.' }).optional(),
  dir: z.enum(['asc', 'desc'], { error: 'Use um destes: asc, desc.' }).default('desc'),
})
export type QueueListQuery = z.output<typeof queueListSchema>

/** GET /api/v1/queue/summary, /queue/wells, /queue/export.csv */
export const queueScopeSchema = z.strictObject(scope)
export type QueueScopeQuery = z.output<typeof queueScopeSchema>

/** GET /api/v1/queue/wells/{wellId} */
export const wellIdParamsSchema = z.object({ wellId: filterTextSchema })

/** GET /api/v1/wells/{wellId}/neighbors */
export const neighborsQuerySchema = z.strictObject({
  page: page.page,
  pageSize: z.coerce.number().int().min(1).max(200).default(10),
})

/** GET /api/v1/fields */
export const fieldsQuerySchema = z.strictObject({ operator: filterTextSchema })
