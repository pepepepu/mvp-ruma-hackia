import type { Database } from './connection.ts'

/**
 * Contadores que mudam quando algo que a fila usa muda. A fila calculada fica em cache em memória
 * e é refeita quando um deles muda, inclusive se a mudança veio de outro processo (ex.: `npm run seed`).
 * - data_version: produção (importação ou remoção de mês). Faz reler o banco inteiro.
 * - params_version: parâmetros da fila. Só refaz o cálculo.
 */
type VersionKey = 'data_version' | 'params_version'

function read(db: Database, key: VersionKey): number {
  const row = db.prepare('SELECT value FROM app_meta WHERE key = ?').get(key)
  return Number(row?.value ?? 0)
}

function bump(db: Database, key: VersionKey): void {
  db.prepare('UPDATE app_meta SET value = CAST(value AS INTEGER) + 1 WHERE key = ?').run(key)
}

export const readDataVersion = (db: Database) => read(db, 'data_version')
/** Deve ser chamado dentro da mesma transação que alterou a produção. */
export const bumpDataVersion = (db: Database) => bump(db, 'data_version')

export const readParamsVersion = (db: Database) => read(db, 'params_version')
/** Deve ser chamado dentro da mesma transação que alterou os parâmetros. */
export const bumpParamsVersion = (db: Database) => bump(db, 'params_version')
