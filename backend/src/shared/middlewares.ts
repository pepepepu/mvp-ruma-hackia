import type { ErrorRequestHandler, RequestHandler } from 'express'
import { HttpError } from './http-error.ts'
import type { Logger } from './logger.ts'

/** Registra método, caminho, status e duração de cada requisição. */
export function requestLogger(log: Logger): RequestHandler {
  return (req, res, next) => {
    const started = performance.now()
    res.on('finish', () => {
      log.info(`${req.method} ${req.originalUrl} ${res.statusCode} ${Math.round(performance.now() - started)}ms`)
    })
    next()
  }
}

/** Rota inexistente → 404 no mesmo formato de erro do resto da API. */
export const notFound: RequestHandler = (req, _res, next) => {
  next(HttpError.notFound(`Rota ${req.method} ${req.path} não existe. Veja a documentação em /docs.`))
}

/**
 * Converte qualquer erro em JSON: { error: { code, message, details? } }.
 * Erros inesperados viram 500 com mensagem genérica; o detalhe só vai para o log.
 */
export function errorHandler(log: Logger): ErrorRequestHandler {
  return (err, _req, res, _next) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } })
      return
    }
    log.error('Erro inesperado', err)
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Erro interno. Tente de novo em instantes.' } })
  }
}
