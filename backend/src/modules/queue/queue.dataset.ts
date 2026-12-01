import type { Database } from '../../database/connection.ts'
import type { AnpWell, Dataset } from './queue.engine.ts'

/**
 * Lê toda a produção do banco e monta um poço por código, com todos os meses.
 * O cadastro (operadora, campo, bacia...) vem do mês mais recente em que o poço aparece (RN-24).
 */
export function loadDataset(db: Database): Dataset {
  const rows = db
    .prepare(
      `SELECT well_id, period, well_operator_name, state, basin, field, fields, operator, contract,
              installation, installation_type, stream, api, petroleum, water, gas_total, hours
       FROM well_production
       ORDER BY well_id, period`,
    )
    .all()

  const wells = new Map<string, AnpWell>()
  const periods = new Set<string>()
  for (const r of rows) {
    const id = String(r.well_id)
    const period = String(r.period)
    periods.add(period)
    let w = wells.get(id)
    if (!w) {
      w = { id, operatorName: '', state: '', basin: '', field: '', fields: [], operator: '', contract: '', installation: '', installationType: '', stream: '', api: null, months: {} }
      wells.set(id, w)
    }
    // Linhas vêm em ordem de mês: cada uma sobrescreve o cadastro, então fica o do mês mais recente.
    w.operatorName = String(r.well_operator_name)
    w.state = String(r.state)
    w.basin = String(r.basin)
    w.field = String(r.field)
    w.fields = JSON.parse(String(r.fields)) as string[]
    w.operator = String(r.operator)
    w.contract = String(r.contract)
    w.installation = String(r.installation)
    w.installationType = String(r.installation_type)
    w.stream = String(r.stream)
    w.api = r.api === null ? null : Number(r.api)
    w.months[period] = { petroleum: Number(r.petroleum), water: Number(r.water), gasTotal: Number(r.gas_total), hours: Number(r.hours) }
  }
  return { wells: [...wells.values()], periods: [...periods].sort() }
}
