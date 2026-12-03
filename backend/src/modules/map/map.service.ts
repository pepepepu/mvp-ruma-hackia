import type { Database } from '../../database/connection.ts'
import { createLocationsRepository } from '../locations/locations.repository.ts'
import type { HistoryPoint, RadarLevel, RadarService } from '../radar/radar.service.ts'
import type { QueueService } from '../queue/queue.service.ts'
import type { QueueScopeQuery } from '../queue/queue.schemas.ts'
import type { AlertState, Status } from '../queue/queue.engine.ts'

export type Placement = 'exact' | 'field'

export interface MapWell {
  wellId: string
  rank: number
  field: string
  latitude: number
  longitude: number
  placement: Placement
  alert: AlertState
  status: Status
  loss: number
  petroleum: number
  probability: number | null
  radarLevel: RadarLevel | null
  history: HistoryPoint[]
}

export interface MapResponse {
  meta: {
    operator: string
    field: string
    period: string | null
    periods: string[]
    targetPeriod: string | null
    total: number
    exact: number
    approximate: number
    missing: number
    hasLocations: boolean
    center: { latitude: number; longitude: number } | null
  }
  data: MapWell[]
}

const spread = (id: string) => {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  const a = ((h >>> 0) % 3600) / 3600 * Math.PI * 2
  const r = 0.004 + (((h >>> 12) % 1000) / 1000) * 0.012
  return { dLat: Math.sin(a) * r, dLon: Math.cos(a) * r }
}

export function createMapService(db: Database, queue: QueueService, radar: RadarService) {
  const locations = createLocationsRepository(db)

  return {
    /**
     * Série mensal do escopo (operadora e campo): R$ em risco total, a parte em Investigar e quantos
     * poços em Investigar. Não depende das coordenadas e responde em poucos KB, para a tela de Relatórios.
     */
    trend(q: QueueScopeQuery) {
      const { meta, data } = queue.items(q)
      const history = radar.history()
      const sums = new Map<string, { loss: number; investigateLoss: number; investigate: number }>()
      for (const item of data) {
        for (const h of history.get(item.wellId) ?? []) {
          let s = sums.get(h.period)
          if (!s) sums.set(h.period, (s = { loss: 0, investigateLoss: 0, investigate: 0 }))
          s.loss += h.loss
          if (h.alert === 'Investigar') {
            s.investigateLoss += h.loss
            s.investigate++
          }
        }
      }
      const periods = [...sums.keys()].sort()
      return {
        meta: { operator: meta.operator, field: meta.field, period: meta.period },
        data: periods.map((period) => ({ period, ...sums.get(period)! })),
      }
    },

    map(q: QueueScopeQuery): MapResponse {
      const { meta, data } = queue.items(q)
      const find = locations.lookup()
      const radarItems = radar.byWell()
      const history = radar.history()
      const placed = data.map((item) => ({ item, at: find(item.wellId) }))

      const centroids = new Map<string, { lat: number; lon: number; n: number }>()
      for (const { item, at } of placed) {
        if (!at) continue
        const c = centroids.get(item.field) ?? { lat: 0, lon: 0, n: 0 }
        c.lat += at.latitude
        c.lon += at.longitude
        c.n++
        centroids.set(item.field, c)
      }

      const wells: MapWell[] = []
      let exact = 0
      let approximate = 0
      for (const { item, at } of placed) {
        let latitude: number
        let longitude: number
        let placement: Placement
        if (at) {
          latitude = at.latitude
          longitude = at.longitude
          placement = 'exact'
          exact++
        } else {
          const c = centroids.get(item.field)
          if (!c) continue
          const s = spread(item.wellId)
          latitude = c.lat / c.n + s.dLat
          longitude = c.lon / c.n + s.dLon
          placement = 'field'
          approximate++
        }
        const r = radarItems.get(item.wellId)
        wells.push({
          wellId: item.wellId,
          rank: item.rank,
          field: item.field,
          latitude,
          longitude,
          placement,
          alert: item.alert,
          status: item.status,
          loss: item.loss,
          petroleum: item.petroleum,
          probability: r?.probability ?? null,
          radarLevel: r?.level ?? null,
          history: history.get(item.wellId) ?? [],
        })
      }

      const center = wells.length
        ? { latitude: wells.reduce((a, w) => a + w.latitude, 0) / wells.length, longitude: wells.reduce((a, w) => a + w.longitude, 0) / wells.length }
        : null
      const periods = [...new Set(wells.flatMap((w) => w.history.map((h) => h.period)))].sort()
      return {
        meta: {
          operator: meta.operator,
          field: meta.field,
          period: meta.period,
          periods,
          targetPeriod: radar.list({ operator: meta.operator, page: 1, pageSize: 1 }).meta.targetPeriod,
          total: data.length,
          exact,
          approximate,
          missing: data.length - exact - approximate,
          hasLocations: locations.count() > 0,
          center,
        },
        data: wells,
      }
    },
  }
}
