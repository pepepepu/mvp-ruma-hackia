import type { DatabaseSync } from 'node:sqlite'

interface Migration {
  version: number
  name: string
  sql: string
}

/**
 * Migrações em ordem. Uma migração aplicada nunca é editada: mudanças no esquema entram como uma nova versão.
 * O esquema está descrito em docs/modelo-de-dados.md.
 */
const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'esquema inicial: arquivos de origem e produção por poço e mês',
    sql: `
      CREATE TABLE source_files (
        id             INTEGER PRIMARY KEY AUTOINCREMENT,
        file_name      TEXT    NOT NULL,
        sha256         TEXT    NOT NULL UNIQUE,
        row_count      INTEGER NOT NULL,
        anp_updated_at TEXT,
        imported_at    TEXT    NOT NULL
      );

      CREATE TABLE well_production (
        well_id            TEXT    NOT NULL,
        period             TEXT    NOT NULL CHECK (period GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
        well_operator_name TEXT    NOT NULL DEFAULT '',
        state              TEXT    NOT NULL DEFAULT '',
        basin              TEXT    NOT NULL DEFAULT '',
        field              TEXT    NOT NULL DEFAULT '',
        fields             TEXT    NOT NULL DEFAULT '[]',
        operator           TEXT    NOT NULL DEFAULT '',
        contract           TEXT    NOT NULL DEFAULT '',
        installation       TEXT    NOT NULL DEFAULT '',
        installation_type  TEXT    NOT NULL DEFAULT '',
        stream             TEXT    NOT NULL DEFAULT '',
        api                REAL,
        oil                REAL    NOT NULL DEFAULT 0,
        condensate         REAL    NOT NULL DEFAULT 0,
        petroleum          REAL    NOT NULL DEFAULT 0,
        gas_assoc          REAL    NOT NULL DEFAULT 0,
        gas_non_assoc      REAL    NOT NULL DEFAULT 0,
        gas_total          REAL    NOT NULL DEFAULT 0,
        gas_royalties      REAL    NOT NULL DEFAULT 0,
        water              REAL    NOT NULL DEFAULT 0,
        hours              REAL    NOT NULL DEFAULT 0,
        source_rows        INTEGER NOT NULL DEFAULT 1,
        source_file_id     INTEGER NOT NULL REFERENCES source_files(id) ON DELETE CASCADE,
        PRIMARY KEY (well_id, period)
      ) WITHOUT ROWID;

      CREATE INDEX idx_well_production_period_operator ON well_production (period, operator);
      CREATE INDEX idx_well_production_basin_period    ON well_production (basin, period);
      CREATE INDEX idx_well_production_source_file     ON well_production (source_file_id);
    `,
  },
  {
    version: 2,
    name: 'decisões, arquivos substituídos e versão dos dados',
    sql: `
      -- Arquivo cujos meses foram todos substituídos por outro: fica registrado (para não voltar na próxima carga).
      ALTER TABLE source_files ADD COLUMN superseded_at TEXT;

      -- Decisão da triagem sobre um poço (uma por poço).
      CREATE TABLE decisions (
        well_id    TEXT PRIMARY KEY,
        status     TEXT NOT NULL CHECK (status IN ('Visita marcada', 'Visitado', 'Descartado')),
        note       TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 500),
        period     TEXT,
        decided_at TEXT NOT NULL
      );

      -- Chave e valor da aplicação. data_version muda a cada alteração na produção, para invalidar o cache da fila.
      CREATE TABLE app_meta (
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      INSERT INTO app_meta (key, value) VALUES ('data_version', '1');
    `,
  },
  {
    version: 3,
    name: 'parâmetros da fila editáveis',
    sql: `
      -- Só os parâmetros alterados ficam aqui; os ausentes usam o padrão (modules/parameters/parameters.definitions.ts).
      CREATE TABLE parameters (
        key        TEXT PRIMARY KEY,
        value      TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      -- params_version muda a cada alteração de parâmetro, para recalcular a fila em cache.
      INSERT INTO app_meta (key, value) VALUES ('params_version', '1');
    `,
  },
  {
    version: 4,
    name: 'localização dos poços',
    sql: `
      CREATE TABLE well_locations (
        well_key  TEXT PRIMARY KEY,
        well_name TEXT NOT NULL,
        latitude  REAL NOT NULL,
        longitude REAL NOT NULL,
        source    TEXT NOT NULL
      ) WITHOUT ROWID;
      INSERT INTO app_meta (key, value) VALUES ('locations_sha', '');
    `,
  },
  {
    version: 5,
    name: 'cadastro dos poços (Tabela de Poços da ANP) e decisões dos poços parados',
    sql: `
      -- Cadastro completo da Tabela de Poços da ANP. Substitui well_locations: as coordenadas passam a vir daqui.
      CREATE TABLE well_registry (
        well_key         TEXT PRIMARY KEY,
        well_name        TEXT NOT NULL,
        latitude         REAL,
        longitude        REAL,
        situation        TEXT NOT NULL DEFAULT '',
        category         TEXT NOT NULL DEFAULT '',
        reclassification TEXT NOT NULL DEFAULT '',
        formation        TEXT NOT NULL DEFAULT '',
        depth_m          REAL,
        field            TEXT NOT NULL DEFAULT '',
        basin            TEXT NOT NULL DEFAULT '',
        operator         TEXT NOT NULL DEFAULT '',
        state            TEXT NOT NULL DEFAULT '',
        onshore          INTEGER,
        source           TEXT NOT NULL
      ) WITHOUT ROWID;
      INSERT INTO well_registry (well_key, well_name, latitude, longitude, source)
        SELECT well_key, well_name, latitude, longitude, source FROM well_locations;
      DROP TABLE well_locations;
      -- Força a próxima carga a reler a tabela, agora com todas as colunas.
      UPDATE app_meta SET value = '' WHERE key = 'locations_sha';

      -- Decisões ganham o tipo: 'queue' (fila de investigação) ou 'idle' (poços parados).
      -- Um poço pode ter uma decisão de cada tipo ao mesmo tempo.
      CREATE TABLE decisions_v5 (
        well_id    TEXT NOT NULL,
        kind       TEXT NOT NULL DEFAULT 'queue' CHECK (kind IN ('queue', 'idle')),
        status     TEXT NOT NULL CHECK (
          (kind = 'queue' AND status IN ('Visita marcada', 'Visitado', 'Descartado')) OR
          (kind = 'idle'  AND status IN ('Avaliar reativação', 'Reativação proposta', 'Descartado'))
        ),
        note       TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 500),
        period     TEXT,
        decided_at TEXT NOT NULL,
        PRIMARY KEY (well_id, kind)
      );
      INSERT INTO decisions_v5 (well_id, kind, status, note, period, decided_at)
        SELECT well_id, 'queue', status, note, period, decided_at FROM decisions;
      DROP TABLE decisions;
      ALTER TABLE decisions_v5 RENAME TO decisions;
    `,
  },
]

export function runMigrations(db: DatabaseSync): number[] {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version    INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    applied_at TEXT NOT NULL
  )`)
  const applied = new Set(
    db.prepare('SELECT version FROM schema_migrations').all().map((r) => Number(r.version)),
  )
  const ran: number[] = []
  for (const m of MIGRATIONS) {
    if (applied.has(m.version)) continue
    db.exec('BEGIN')
    try {
      db.exec(m.sql)
      db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(m.version, m.name, new Date().toISOString())
      db.exec('COMMIT')
      ran.push(m.version)
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
  return ran
}
