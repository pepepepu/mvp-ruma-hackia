import type { Database } from './connection.ts'

/**
 * Número que muda sempre que a produção gravada muda (importação ou remoção de mês).
 * A fila calculada fica em cache em memória e é refeita quando este número muda, inclusive
 * quando a mudança veio de outro processo (ex.: `npm run seed` com a API no ar).
 */
export function readDataVersion(db: Database): number {
  const row = db.prepare("SELECT value FROM app_meta WHERE key = 'data_version'").get()
  return Number(row?.value ?? 0)
}

/** Deve ser chamado dentro da mesma transação que alterou a produção. */
export function bumpDataVersion(db: Database): void {
  db.prepare("UPDATE app_meta SET value = CAST(value AS INTEGER) + 1 WHERE key = 'data_version'").run()
}
