import { transaction, type Database } from '../../database/connection.ts'
import { bumpParamsVersion } from '../../database/data-version.ts'
import { DEFAULT_PARAMS, definitionOf, type ParamKey, type ParamValues } from './parameters.definitions.ts'

export interface StoredParameters {
  values: ParamValues
  /** Chaves com valor diferente do padrão. */
  customized: ParamKey[]
  /** Última alteração salva; null se tudo está no padrão. */
  updatedAt: string | null
}

/**
 * Guarda só os parâmetros diferentes do padrão. Um valor salvo igual ao padrão apaga a linha,
 * então "restaurar padrão" e "nunca mudou" são o mesmo estado.
 */
export function createParametersRepository(db: Database) {
  function read(): StoredParameters {
    const rows = db.prepare('SELECT key, value, updated_at FROM parameters').all()
    const values = { ...DEFAULT_PARAMS } as Record<string, number | string>
    const customized: ParamKey[] = []
    let updatedAt: string | null = null
    for (const r of rows) {
      const def = definitionOf(String(r.key))
      if (!def) continue // parâmetro que deixou de existir: ignorado
      values[def.key] = def.type === 'number' ? Number(r.value) : String(r.value)
      customized.push(def.key as ParamKey)
      if (!updatedAt || String(r.updated_at) > updatedAt) updatedAt = String(r.updated_at)
    }
    return { values: values as ParamValues, customized, updatedAt }
  }

  /** Grava os valores (já validados) e muda a versão dos parâmetros. */
  function save(changes: Partial<ParamValues>, now = new Date()) {
    transaction(db, () => {
      const upsert = db.prepare(
        `INSERT INTO parameters (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      const remove = db.prepare('DELETE FROM parameters WHERE key = ?')
      for (const [key, value] of Object.entries(changes)) {
        if (value === DEFAULT_PARAMS[key as ParamKey]) remove.run(key)
        else upsert.run(key, String(value), now.toISOString())
      }
      bumpParamsVersion(db)
    })
  }

  /** Volta todos os parâmetros ao padrão. */
  function reset() {
    transaction(db, () => {
      db.exec('DELETE FROM parameters')
      bumpParamsVersion(db)
    })
  }

  return { read, save, reset }
}

export type ParametersRepository = ReturnType<typeof createParametersRepository>
