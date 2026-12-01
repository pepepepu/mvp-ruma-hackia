import type { SQLInputValue } from 'node:sqlite'
import type { Database } from '../../database/connection.ts'
import { bswOf, daysInPeriod, round, uptimeOf } from './production.metrics.ts'
import type { OperatorsQuery, ProductionQuery, SortField } from './production.schemas.ts'
import type {
  MonthlyVolumes,
  OperatorSummary,
  Page,
  PeriodSummary,
  ProductionRecord,
  WellDetail,
  WellInfo,
} from './production.types.ts'

type Row = Record<string, unknown>

const SORT_COLUMNS: Record<SortField, string> = {
  period: 'wp.period',
  wellId: 'wp.well_id',
  operator: 'wp.operator',
  field: 'wp.field',
  petroleum: 'wp.petroleum',
  oil: 'wp.oil',
  water: 'wp.water',
  gas: 'wp.gas_total',
  hours: 'wp.hours',
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const num = (v: unknown) => Number(v ?? 0)

function toWellInfo(r: Row): WellInfo {
  return {
    wellId: str(r.well_id),
    wellOperatorName: str(r.well_operator_name),
    state: str(r.state),
    basin: str(r.basin),
    field: str(r.field),
    fields: JSON.parse(str(r.fields) || '[]') as string[],
    operator: str(r.operator),
    contract: str(r.contract),
    installation: str(r.installation),
    installationType: str(r.installation_type),
    stream: str(r.stream),
    api: r.api === null || r.api === undefined ? null : num(r.api),
  }
}

function toVolumes(r: Row): MonthlyVolumes {
  const period = str(r.period)
  const petroleum = num(r.petroleum)
  const water = num(r.water)
  const hours = num(r.hours)
  const bsw = bswOf(petroleum, water)
  return {
    period,
    oil: round(num(r.oil)),
    condensate: round(num(r.condensate)),
    petroleum: round(petroleum),
    gasAssoc: round(num(r.gas_assoc)),
    gasNonAssoc: round(num(r.gas_non_assoc)),
    gasTotal: round(num(r.gas_total)),
    gasRoyalties: round(num(r.gas_royalties)),
    water: round(water),
    hours,
    bsw: bsw === null ? null : round(bsw),
    uptime: round(uptimeOf(hours, period)),
  }
}

export function createProductionRepository(db: Database) {
  function latestPeriod(): string | null {
    const row = db.prepare('SELECT MAX(period) AS period FROM well_production').get()
    return row?.period ? String(row.period) : null
  }

  /** Converte "latest" no mês mais recente do banco; null quando o banco está vazio. */
  function resolvePeriod(period: string | undefined): string | null | undefined {
    return period === 'latest' ? latestPeriod() : period
  }

  function findProduction(q: ProductionQuery): Page<ProductionRecord> {
    const period = resolvePeriod(q.period)
    const empty = (): Page<ProductionRecord> => ({
      data: [],
      meta: { page: q.page, pageSize: q.pageSize, total: 0, totalPages: 0, period: null },
    })
    if (period === null) return empty()

    const where: string[] = []
    const params: SQLInputValue[] = []
    const add = (sql: string, ...values: SQLInputValue[]) => {
      where.push(sql)
      params.push(...values)
    }
    if (period) add('wp.period = ?', period)
    if (q.from) add('wp.period >= ?', q.from)
    if (q.to) add('wp.period <= ?', q.to)
    if (q.operator) add('wp.operator = ? COLLATE NOCASE', q.operator)
    if (q.basin) add('wp.basin = ? COLLATE NOCASE', q.basin)
    if (q.state) add('wp.state = ? COLLATE NOCASE', q.state)
    if (q.wellId) add('wp.well_id = ? COLLATE NOCASE', q.wellId)
    if (q.field)
      add(
        '(wp.field = ? COLLATE NOCASE OR EXISTS (SELECT 1 FROM json_each(wp.fields) f WHERE f.value = ? COLLATE NOCASE))',
        q.field,
        q.field,
      )
    if (q.producing !== undefined) add(q.producing ? 'wp.petroleum > 0' : 'wp.petroleum = 0')
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''

    const total = num(db.prepare(`SELECT COUNT(*) AS total FROM well_production wp ${whereSql}`).get(...params)?.total)
    const direction = q.order === 'asc' ? 'ASC' : 'DESC'
    // Desempate fixo (mês mais recente, depois poço) para a paginação ser estável.
    const orderSql = `ORDER BY ${SORT_COLUMNS[q.sort]} ${direction}, wp.period DESC, wp.well_id ASC`
    const rows = db
      .prepare(
        `SELECT wp.*, sf.file_name AS source_file
         FROM well_production wp JOIN source_files sf ON sf.id = wp.source_file_id
         ${whereSql} ${orderSql} LIMIT ? OFFSET ?`,
      )
      .all(...params, q.pageSize, (q.page - 1) * q.pageSize)

    return {
      data: rows.map((r) => ({
        ...toWellInfo(r),
        ...toVolumes(r),
        sourceRows: num(r.source_rows),
        sourceFile: str(r.source_file),
      })),
      meta: { page: q.page, pageSize: q.pageSize, total, totalPages: Math.ceil(total / q.pageSize), period: period ?? null },
    }
  }

  function findWell(wellId: string): WellDetail | null {
    const rows = db.prepare('SELECT * FROM well_production WHERE well_id = ? COLLATE NOCASE ORDER BY period').all(wellId)
    const last = rows.at(-1)
    if (!last) return null
    return {
      well: toWellInfo(last),
      firstPeriod: str(rows[0]!.period),
      lastPeriod: str(last.period),
      history: rows.map((r) => ({ ...toVolumes(r), operator: str(r.operator), field: str(r.field) })),
    }
  }

  function listPeriods(): PeriodSummary[] {
    return db
      .prepare(
        `SELECT wp.period,
                COUNT(*)                      AS wells,
                SUM(wp.petroleum > 0)         AS producing_wells,
                COUNT(DISTINCT wp.operator)   AS operators,
                SUM(wp.petroleum)             AS petroleum,
                SUM(wp.water)                 AS water,
                SUM(wp.gas_total)             AS gas_total,
                MAX(sf.file_name)             AS source_file,
                MAX(sf.imported_at)           AS imported_at,
                MAX(sf.anp_updated_at)        AS anp_updated_at
         FROM well_production wp JOIN source_files sf ON sf.id = wp.source_file_id
         GROUP BY wp.period
         ORDER BY wp.period`,
      )
      .all()
      .map((r) => {
        const period = str(r.period)
        const bsw = bswOf(num(r.petroleum), num(r.water))
        return {
          period,
          days: daysInPeriod(period),
          wells: num(r.wells),
          producingWells: num(r.producing_wells),
          operators: num(r.operators),
          petroleum: round(num(r.petroleum), 3),
          water: round(num(r.water), 3),
          gasTotal: round(num(r.gas_total), 3),
          bsw: bsw === null ? null : round(bsw),
          sourceFile: str(r.source_file),
          importedAt: str(r.imported_at),
          anpUpdatedAt: r.anp_updated_at ? str(r.anp_updated_at) : null,
        }
      })
  }

  function listOperators(q: OperatorsQuery): { period: string | null; data: OperatorSummary[] } {
    const period = resolvePeriod(q.period) ?? null
    if (!period) return { period: null, data: [] }
    const params: SQLInputValue[] = [period]
    let basinSql = ''
    if (q.basin) {
      basinSql = 'AND basin = ? COLLATE NOCASE'
      params.push(q.basin)
    }
    const data = db
      .prepare(
        `SELECT operator,
                COUNT(*)              AS wells,
                SUM(petroleum > 0)    AS producing_wells,
                COUNT(DISTINCT basin) AS basins,
                COUNT(DISTINCT field) AS fields,
                SUM(petroleum)        AS petroleum,
                SUM(water)            AS water,
                SUM(gas_total)        AS gas_total
         FROM well_production
         WHERE period = ? ${basinSql}
         GROUP BY operator
         ORDER BY SUM(petroleum) DESC, operator ASC`,
      )
      .all(...params)
      .map((r) => {
        const bsw = bswOf(num(r.petroleum), num(r.water))
        return {
          operator: str(r.operator),
          wells: num(r.wells),
          producingWells: num(r.producing_wells),
          basins: num(r.basins),
          fields: num(r.fields),
          petroleum: round(num(r.petroleum), 3),
          water: round(num(r.water), 3),
          gasTotal: round(num(r.gas_total), 3),
          bsw: bsw === null ? null : round(bsw),
        }
      })
    return { period, data }
  }

  function stats() {
    const r = db
      .prepare('SELECT COUNT(*) AS records, COUNT(DISTINCT well_id) AS wells, COUNT(DISTINCT period) AS periods, MAX(period) AS latest FROM well_production')
      .get()
    return {
      records: num(r?.records),
      wells: num(r?.wells),
      periods: num(r?.periods),
      latestPeriod: r?.latest ? str(r.latest) : null,
    }
  }

  return { latestPeriod, findProduction, findWell, listPeriods, listOperators, stats }
}

export type ProductionRepository = ReturnType<typeof createProductionRepository>
