import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { transaction, type Database } from '../../database/connection.ts'
import type { Logger } from '../../shared/logger.ts'
import { looksLikeLocations, parseLocations, wellKey, type RegistryRow } from './locations.parser.ts'

export interface WellLocation {
  latitude: number
  longitude: number
}

/** Poço da Tabela de Poços da ANP, como está no banco (well_registry). */
export type RegistryEntry = RegistryRow

export function isLocationsFile(file: string): boolean {
  try {
    const head = readFileSync(file).subarray(0, 4096).toString('latin1').split(/\r?\n/)[0] ?? ''
    return looksLikeLocations(head)
  } catch {
    return false
  }
}

export function locationFilesIn(dir: string): string[] {
  if (!existsSync(dir)) return []
  const out: string[] = []
  for (const entry of readdirSync(dir).sort()) {
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) {
      for (const inner of readdirSync(full).sort()) {
        const f = path.join(full, inner)
        if (inner.toLowerCase().endsWith('.csv') && isLocationsFile(f)) out.push(f)
      }
    } else if (entry.toLowerCase().endsWith('.csv') && isLocationsFile(full)) out.push(full)
  }
  return out
}

export function importLocations(db: Database, fileName: string, content: Uint8Array): { status: 'imported' | 'skipped'; locations: number; skipped: number } {
  const sha = createHash('sha256').update(content).digest('hex')
  const current = db.prepare("SELECT value FROM app_meta WHERE key = 'locations_sha'").get()
  if (current?.value === sha) return { status: 'skipped', locations: 0, skipped: 0 }
  const parsed = parseLocations(content)
  transaction(db, () => {
    db.exec('DELETE FROM well_registry')
    const insert = db.prepare(
      `INSERT INTO well_registry (well_key, well_name, latitude, longitude, situation, category, reclassification, formation,
         depth_m, field, basin, operator, state, onshore, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    for (const r of parsed.registry)
      insert.run(r.key, r.name, r.latitude, r.longitude, r.situation, r.category, r.reclassification, r.formation, r.depth, r.field, r.basin, r.operator, r.state, r.onshore === null ? null : r.onshore ? 1 : 0, fileName)
    db.prepare("UPDATE app_meta SET value = ? WHERE key = 'locations_sha'").run(sha)
  })
  return { status: 'imported', locations: parsed.locations.length, skipped: parsed.skipped }
}

export function seedLocations(db: Database, dir: string, log: Logger): void {
  const files = locationFilesIn(dir)
  if (!files.length) {
    log.info('Sem tabela de poços com coordenadas na pasta de carga. O mapa usa só o que já está no banco.')
    return
  }
  const file = files.at(-1)!
  try {
    const r = importLocations(db, path.basename(file), readFileSync(file))
    if (r.status === 'imported') log.info(`Coordenadas importadas de ${path.basename(file)}: ${r.locations} poços (${r.skipped} linhas sem coordenada)`)
    else log.info(`Coordenadas de ${path.basename(file)} já estavam no banco.`)
  } catch (err) {
    log.error(`Falha ao ler as coordenadas de ${path.basename(file)}: ${err instanceof Error ? err.message : String(err)}`)
  }
}

export function createLocationsRepository(db: Database) {
  return {
    count(): number {
      return Number(db.prepare('SELECT COUNT(*) AS n FROM well_registry WHERE latitude IS NOT NULL').get()?.n ?? 0)
    },
    version(): string {
      return String(db.prepare("SELECT value FROM app_meta WHERE key = 'locations_sha'").get()?.value ?? '')
    },
    lookup(): (wellId: string) => WellLocation | null {
      const rows = db.prepare('SELECT well_key, latitude, longitude FROM well_registry WHERE latitude IS NOT NULL AND longitude IS NOT NULL').all()
      const map = new Map(rows.map((r) => [String(r.well_key), { latitude: Number(r.latitude), longitude: Number(r.longitude) }]))
      return (wellId: string) => map.get(wellKey(wellId)) ?? null
    },
    /** Cadastro completo, por chave do poço (wellKey). */
    registry(): Map<string, RegistryEntry> {
      const rows = db.prepare('SELECT * FROM well_registry').all()
      const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))
      return new Map(
        rows.map((r) => [
          String(r.well_key),
          {
            key: String(r.well_key),
            name: String(r.well_name),
            latitude: num(r.latitude),
            longitude: num(r.longitude),
            situation: String(r.situation),
            category: String(r.category),
            reclassification: String(r.reclassification),
            formation: String(r.formation),
            depth: num(r.depth_m),
            field: String(r.field),
            basin: String(r.basin),
            operator: String(r.operator),
            state: String(r.state),
            onshore: r.onshore === null ? null : Number(r.onshore) === 1,
          },
        ]),
      )
    },
  }
}
