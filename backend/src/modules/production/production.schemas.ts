import { z } from 'zod'
import { filterTextSchema, periodSchema } from '../../shared/validation.ts'

export const SORT_FIELDS = ['period', 'wellId', 'operator', 'field', 'petroleum', 'oil', 'water', 'gas', 'hours'] as const
export type SortField = (typeof SORT_FIELDS)[number]

const latestOrPeriod = z.union([z.literal('latest'), periodSchema], {
  error: 'Use o formato AAAA-MM (ex.: 2026-10) ou "latest".',
})

/** GET /api/v1/production */
export const productionQuerySchema = z
  .strictObject({
    period: latestOrPeriod.optional(),
    from: periodSchema.optional(),
    to: periodSchema.optional(),
    operator: filterTextSchema.optional(),
    basin: filterTextSchema.optional(),
    state: filterTextSchema.optional(),
    field: filterTextSchema.optional(),
    wellId: filterTextSchema.optional(),
    producing: z.enum(['true', 'false'], { error: 'Use true ou false.' }).transform((v) => v === 'true').optional(),
    sort: z.enum(SORT_FIELDS, { error: `Use um destes: ${SORT_FIELDS.join(', ')}.` }).default('period'),
    order: z.enum(['asc', 'desc'], { error: 'Use asc ou desc.' }).default('desc'),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(500).default(50),
  })
  .refine((q) => !(q.period && (q.from || q.to)), {
    message: 'Use period sozinho, ou from/to para um intervalo, não os dois.',
    path: ['period'],
  })
  .refine((q) => !(q.from && q.to && q.from > q.to), { message: 'from deve ser anterior ou igual a to.', path: ['from'] })

export type ProductionQuery = z.output<typeof productionQuerySchema>

/** GET /api/v1/operators */
export const operatorsQuerySchema = z.strictObject({
  period: latestOrPeriod.default('latest'),
  basin: filterTextSchema.optional(),
})

export type OperatorsQuery = z.output<typeof operatorsQuerySchema>

/** GET /api/v1/wells/:wellId */
export const wellParamsSchema = z.object({ wellId: filterTextSchema })
