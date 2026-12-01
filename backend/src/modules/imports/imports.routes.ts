import express, { Router } from 'express'
import { z } from 'zod'
import type { Database } from '../../database/connection.ts'
import { importAnpFile, removePeriod } from '../../seed/importer.ts'
import { HttpError } from '../../shared/http-error.ts'
import { parseInput, periodSchema } from '../../shared/validation.ts'
import { createImportsRepository } from './imports.repository.ts'

/** Tamanho máximo de um CSV enviado. Os arquivos mensais da ANP (Terra) têm cerca de 3 MB. */
export const MAX_UPLOAD = '30mb'

const uploadQuerySchema = z.strictObject({
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[^/\\]+$/, 'Informe só o nome do arquivo, sem pastas.')
    .default('upload.csv'),
})
const periodParamsSchema = z.object({ period: periodSchema })

export function importsRoutes(db: Database): Router {
  const repo = createImportsRepository(db)
  const router = Router()

  router.get('/imports', (_req, res) => {
    res.json({ data: repo.listSourceFiles() })
  })

  /** Corpo = bytes do CSV da ANP, sem edição (Content-Type text/csv ou application/octet-stream). */
  router.post('/imports', express.raw({ type: () => true, limit: MAX_UPLOAD }), (req, res) => {
    const { fileName } = parseInput(uploadQuerySchema, req.query)
    const body: unknown = req.body
    if (!(body instanceof Uint8Array) || !body.length)
      throw HttpError.badRequest('Envie o conteúdo do CSV no corpo da requisição.', [{ param: 'body', message: 'Corpo vazio.' }])
    const result = importAnpFile(db, fileName, body)
    if (result.status === 'failed') throw HttpError.unprocessable(result.reason ?? 'Arquivo inválido.')
    res.status(result.status === 'imported' ? 201 : 200).json(result)
  })

  router.delete('/periods/:period', (req, res) => {
    const { period } = parseInput(periodParamsSchema, req.params)
    if (!removePeriod(db, period)) throw HttpError.notFound(`O mês ${period} não está no banco.`)
    res.status(204).end()
  })

  return router
}
