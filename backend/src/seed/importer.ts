import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { transaction, type Database } from '../database/connection.ts'
import { bumpDataVersion } from '../database/data-version.ts'
import type { Logger } from '../shared/logger.ts'
import { decodeFile, parseAnpCsv } from './anp-csv.ts'
import { isLocationsFile } from '../modules/locations/locations.repository.ts'

export type ImportStatus = 'imported' | 'skipped' | 'failed'

export interface ImportResult {
  file: string
  status: ImportStatus
  /** Meses que o arquivo trouxe (AAAA-MM). */
  periods: string[]
  /** Meses que já existiam no banco e foram substituídos por este arquivo. */
  replacedPeriods: string[]
  /** Linhas de dados válidas no CSV. */
  rows: number
  /** Registros gravados (um por poço e mês). */
  records: number
  reason?: string
}

const INSERT_PRODUCTION = `
  INSERT INTO well_production (
    well_id, period, well_operator_name, state, basin, field, fields, operator, contract,
    installation, installation_type, stream, api,
    oil, condensate, petroleum, gas_assoc, gas_non_assoc, gas_total, gas_royalties, water, hours,
    source_rows, source_file_id
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`

/**
 * Importa um CSV da ANP para o banco, em uma única transação.
 *
 * Regras (docs/regras-de-negocio.md, seção "Carga dos dados"):
 * 1. Arquivo com o mesmo conteúdo (SHA-256) de um já importado é ignorado: a carga pode rodar a cada inicialização.
 *    Vale também para um arquivo já substituído por uma versão mais nova, que assim não volta a valer.
 * 2. Os meses do arquivo substituem por completo os mesmos meses já gravados.
 * 3. Arquivos de origem que ficarem sem nenhum registro são marcados como substituídos (superseded_at).
 */
export function importAnpFile(db: Database, fileName: string, content: Uint8Array, now = new Date()): ImportResult {
  const sha256 = createHash('sha256').update(content).digest('hex')
  const base: ImportResult = { file: fileName, status: 'skipped', periods: [], replacedPeriods: [], rows: 0, records: 0 }

  const existing = db.prepare('SELECT file_name, superseded_at FROM source_files WHERE sha256 = ?').get(sha256)
  if (existing)
    return {
      ...base,
      reason: existing.superseded_at
        ? `Conteúdo idêntico a ${String(existing.file_name)}, que já foi substituído por uma versão mais nova.`
        : `Conteúdo idêntico já importado (${String(existing.file_name)}).`,
    }

  let parsed
  try {
    parsed = parseAnpCsv(decodeFile(content))
  } catch (err) {
    return { ...base, status: 'failed', reason: err instanceof Error ? err.message : String(err) }
  }

  return transaction(db, () => {
    const placeholders = parsed.periods.map(() => '?').join(', ')
    const replacedPeriods = db
      .prepare(`SELECT DISTINCT period FROM well_production WHERE period IN (${placeholders}) ORDER BY period`)
      .all(...parsed.periods)
      .map((r) => String(r.period))
    db.prepare(`DELETE FROM well_production WHERE period IN (${placeholders})`).run(...parsed.periods)

    const { lastInsertRowid } = db
      .prepare('INSERT INTO source_files (file_name, sha256, row_count, anp_updated_at, imported_at) VALUES (?, ?, ?, ?, ?)')
      .run(fileName, sha256, parsed.rows, parsed.anpUpdatedAt || null, now.toISOString())

    const insert = db.prepare(INSERT_PRODUCTION)
    for (const r of parsed.records) {
      insert.run(
        r.wellId, r.period, r.wellOperatorName, r.state, r.basin, r.field, JSON.stringify(r.fields), r.operator, r.contract,
        r.installation, r.installationType, r.stream, r.api,
        r.oil, r.condensate, r.petroleum, r.gasAssoc, r.gasNonAssoc, r.gasTotal, r.gasRoyalties, r.water, r.hours,
        r.sourceRows, lastInsertRowid,
      )
    }

    db.prepare(
      `UPDATE source_files SET superseded_at = ?
       WHERE superseded_at IS NULL AND id NOT IN (SELECT DISTINCT source_file_id FROM well_production)`,
    ).run(now.toISOString())
    bumpDataVersion(db)

    return {
      ...base,
      status: 'imported' as const,
      periods: parsed.periods,
      replacedPeriods,
      rows: parsed.rows,
      records: parsed.records.length,
      reason: parsed.skippedRows ? `${parsed.skippedRows} linha(s) sem poço ou período foram ignoradas.` : undefined,
    }
  })
}

/**
 * Remove um mês inteiro do banco. Devolve quantos registros saíram (0 se o mês não existia).
 * O registro do arquivo de origem também sai quando ele fica sem dados, para que o mesmo arquivo
 * possa ser importado de novo. Por isso, um mês cuja planilha continua em dadosPublicosPocos/
 * volta na próxima carga (RN-19).
 */
export function removePeriod(db: Database, period: string): number {
  return transaction(db, () => {
    const { changes } = db.prepare('DELETE FROM well_production WHERE period = ?').run(period)
    if (!changes) return 0
    db.exec(
      `DELETE FROM source_files
       WHERE superseded_at IS NULL AND id NOT IN (SELECT DISTINCT source_file_id FROM well_production)`,
    )
    bumpDataVersion(db)
    return Number(changes)
  })
}

/**
 * Importa todos os .csv de uma pasta, em ordem alfabética do nome.
 * Com os nomes da ANP (AAAA_MM_producao_Terra.csv), isso equivale à ordem cronológica,
 * então, se dois arquivos trouxerem o mesmo mês, vale o último da lista.
 */
export function seedFromDirectory(db: Database, dir: string, log: Logger): ImportResult[] {
  if (!existsSync(dir)) {
    log.warn(`Pasta de carga não encontrada: ${dir}. Nenhum dado importado.`)
    return []
  }
  const files = readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith('.csv') && !isLocationsFile(path.join(dir, f)))
    .sort((a, b) => a.localeCompare(b))
  if (!files.length) log.warn(`Nenhum .csv em ${dir}.`)

  const results: ImportResult[] = []
  for (const file of files) {
    const started = performance.now()
    const result = importAnpFile(db, file, readFileSync(path.join(dir, file)))
    const ms = Math.round(performance.now() - started)
    results.push(result)
    if (result.status === 'imported')
      log.info(
        `Importado ${file}: ${result.periods.join(', ')} · ${result.records} poços/mês de ${result.rows} linhas` +
          (result.replacedPeriods.length ? ` · substituiu ${result.replacedPeriods.join(', ')}` : '') +
          ` (${ms} ms)` + (result.reason ? ` · ${result.reason}` : ''),
      )
    else if (result.status === 'failed') log.error(`Falha ao importar ${file}: ${result.reason}`)
    else log.info(`Ignorado ${file}: ${result.reason}`)
  }
  return results
}
