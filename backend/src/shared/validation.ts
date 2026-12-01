import { z } from 'zod'
import { HttpError } from './http-error.ts'

/** Valida req.query/req.params com um schema zod; em caso de erro, lança 400 com a lista de problemas por parâmetro. */
export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input)
  if (result.success) return result.data
  const details = result.error.issues.flatMap((issue) =>
    issue.code === 'unrecognized_keys'
      ? issue.keys.map((key) => ({ param: key, message: 'Parâmetro desconhecido. Veja os aceitos em /docs.' }))
      : [{ param: issue.path.join('.'), message: issue.message }],
  )
  throw HttpError.badRequest('Parâmetros inválidos.', details)
}

export const PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/

/** Mês no formato AAAA-MM. */
export const periodSchema = z.string().regex(PERIOD_PATTERN, 'Use o formato AAAA-MM, por exemplo 2026-10.')

/** Texto de filtro: sem espaços nas pontas, entre 1 e 120 caracteres. */
export const filterTextSchema = z.string().trim().min(1, 'Não pode ser vazio.').max(120)
