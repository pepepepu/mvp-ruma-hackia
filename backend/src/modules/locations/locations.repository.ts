import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { transaction, type Database } from '../../database/connection.ts'
import type { Logger } from '../../shared/logger.ts'
import { looksLikeLocations, parseLocations, wellKey } from './locations.parser.ts'

export interface WellLocation {
  latitude: number
  longitude: number
}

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
    db.exec('DELETE FROM well_locations')
    const insert = db.prepare('INSERT INTO well_locations (well_key, well_name, latitude, longitude, source) VALUES (?, ?, ?, ?, ?)')
    for (const l of parsed.locations) insert.run(l.key, l.name, l.latitude, l.longitude, fileName)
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
      return Number(db.prepare('SELECT COUNT(*) AS n FROM well_locations').get()?.n ?? 0)
    },
    version(): string {
      return String(db.prepare("SELECT value FROM app_meta WHERE key = 'locations_sha'").get()?.value ?? '')
    },
    lookup(): (wellId: string) => WellLocation | null {
      const rows = db.prepare('SELECT well_key, latitude, longitude FROM well_locations').all()
      const map = new Map(rows.map((r) => [String(r.well_key), { latitude: Number(r.latitude), longitude: Number(r.longitude) }]))
      return (wellId: string) => map.get(wellKey(wellId)) ?? null
    },
  }
}
