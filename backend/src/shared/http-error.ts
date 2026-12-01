/** Erro com status HTTP e código estável, convertido em resposta JSON pelo error handler. */
export class HttpError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.code = code
    this.details = details
  }

  static notFound(message: string) {
    return new HttpError(404, 'NOT_FOUND', message)
  }

  static badRequest(message: string, details?: unknown) {
    return new HttpError(400, 'VALIDATION_ERROR', message, details)
  }

  static conflict(message: string) {
    return new HttpError(409, 'CONFLICT', message)
  }

  static unprocessable(message: string) {
    return new HttpError(422, 'INVALID_FILE', message)
  }
}
