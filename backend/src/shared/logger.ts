type Level = 'info' | 'warn' | 'error'

function write(level: Level, message: string, extra?: unknown) {
  const line = `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} ${message}`
  const out = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log
  if (extra === undefined) out(line)
  else out(line, extra)
}

export interface Logger {
  info(message: string, extra?: unknown): void
  warn(message: string, extra?: unknown): void
  error(message: string, extra?: unknown): void
}

export const logger: Logger = {
  info: (m, e) => write('info', m, e),
  warn: (m, e) => write('warn', m, e),
  error: (m, e) => write('error', m, e),
}

/** Logger mudo, usado nos testes. */
export const silentLogger: Logger = { info() {}, warn() {}, error() {} }
