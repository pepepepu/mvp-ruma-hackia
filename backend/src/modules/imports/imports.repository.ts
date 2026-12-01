import type { Database } from '../../database/connection.ts'

export interface SourceFile {
  id: number
  fileName: string
  sha256: string
  rowCount: number
  records: number
  periods: string[]
  anpUpdatedAt: string | null
  importedAt: string
}

export function createImportsRepository(db: Database) {
  function listSourceFiles(): SourceFile[] {
    return db
      .prepare(
        `SELECT sf.*,
                (SELECT COUNT(*) FROM well_production wp WHERE wp.source_file_id = sf.id)                      AS records,
                (SELECT json_group_array(DISTINCT wp.period) FROM well_production wp WHERE wp.source_file_id = sf.id) AS periods
         FROM source_files sf
         WHERE sf.superseded_at IS NULL
         ORDER BY sf.file_name`,
      )
      .all()
      .map((r) => ({
        id: Number(r.id),
        fileName: String(r.file_name),
        sha256: String(r.sha256),
        rowCount: Number(r.row_count),
        records: Number(r.records),
        periods: (JSON.parse(String(r.periods ?? '[]')) as string[]).sort(),
        anpUpdatedAt: r.anp_updated_at ? String(r.anp_updated_at) : null,
        importedAt: String(r.imported_at),
      }))
  }

  return { listSourceFiles }
}
