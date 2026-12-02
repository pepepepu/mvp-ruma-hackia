/** Uma função por rota do backend. Nenhum componente chama fetch direto: tudo passa por aqui. */
import type { DecisionStatus, Settings } from '../domain/types'
import { apiUrl, request } from './client'
import type {
  Decision,
  ImportResult,
  MapResponse,
  RadarLevel,
  RadarPage,
  RadarWell,
  NeighborsResponse,
  OperatorSummary,
  ParametersState,
  ParameterValues,
  PeriodSummary,
  QueueImpact,
  QueuePage,
  QueueSummary,
  QueueWellDetail,
  StatusFilter,
  WellOption,
} from './types'

/** Escopo da fila: operadora e, opcionalmente, campo (o campo vazio não vai na URL). */
const scope = (s: Settings) => ({ operator: s.operator, field: s.field || undefined })

export interface QueueQuery {
  status?: StatusFilter
  search?: string
  filterField?: string
  page?: number
  pageSize?: number
}

export const getOperators = (signal?: AbortSignal) =>
  request<{ period: string | null; data: OperatorSummary[] }>('/api/v1/operators', { signal })

export const getFields = (operator: string, signal?: AbortSignal) =>
  request<{ data: string[] }>('/api/v1/fields', { params: { operator }, signal })

export const getPeriods = (signal?: AbortSignal) => request<{ data: PeriodSummary[] }>('/api/v1/periods', { signal })

export const getSummary = (s: Settings, signal?: AbortSignal) =>
  request<QueueSummary>('/api/v1/queue/summary', { params: scope(s), signal })

export const getQueue = (s: Settings, q: QueueQuery, signal?: AbortSignal) =>
  request<QueuePage>('/api/v1/queue', {
    params: { ...scope(s), status: q.status === 'all' ? undefined : q.status, search: q.search, filterField: q.filterField, page: q.page, pageSize: q.pageSize },
    signal,
  })

export const getWellOptions = (s: Settings, signal?: AbortSignal) =>
  request<{ data: WellOption[] }>('/api/v1/queue/wells', { params: scope(s), signal })

export const getQueueWell = (s: Settings, wellId: string, signal?: AbortSignal) =>
  request<QueueWellDetail>(`/api/v1/queue/wells/${encodeURIComponent(wellId)}`, { params: scope(s), signal })

export const getNeighbors = (wellId: string, page: number, pageSize: number, signal?: AbortSignal) =>
  request<NeighborsResponse>(`/api/v1/wells/${encodeURIComponent(wellId)}/neighbors`, { params: { page, pageSize }, signal })

export const exportQueueUrl = (s: Settings) => apiUrl('/api/v1/queue/export.csv', scope(s))

export const putDecision = (wellId: string, status: DecisionStatus, note: string) =>
  request<Decision>(`/api/v1/decisions/${encodeURIComponent(wellId)}`, { method: 'PUT', json: { status, note } })

export const deleteDecision = (wellId: string) =>
  request<void>(`/api/v1/decisions/${encodeURIComponent(wellId)}`, { method: 'DELETE' })

export const uploadImport = (fileName: string, content: ArrayBuffer) =>
  request<ImportResult>('/api/v1/imports', { method: 'POST', params: { fileName }, body: content, contentType: 'text/csv' })

export const deletePeriod = (period: string) => request<void>(`/api/v1/periods/${period}`, { method: 'DELETE' })

export const getParameters = (signal?: AbortSignal) => request<ParametersState>('/api/v1/parameters', { signal })

/** Salva só as chaves enviadas. Vale para toda a equipe na hora. */
export const saveParameters = (values: Partial<ParameterValues>) =>
  request<ParametersState>('/api/v1/parameters', { method: 'PUT', json: { values } })

export const resetParameters = () => request<ParametersState>('/api/v1/parameters', { method: 'DELETE' })

/** Impacto dos valores em teste na fila do escopo, sem salvar. */
export const simulateParameters = (s: Settings, values: Partial<ParameterValues>, signal?: AbortSignal) =>
  request<{ current: QueueImpact; preview: QueueImpact }>('/api/v1/parameters/simulate', {
    method: 'POST',
    json: { operator: s.operator, field: s.field || undefined, values },
    signal,
  })

export const getRadar = (s: Settings, q: { level?: RadarLevel; page?: number; pageSize?: number }, signal?: AbortSignal) =>
  request<RadarPage>('/api/v1/radar', { params: { ...scope(s), level: q.level, page: q.page, pageSize: q.pageSize }, signal })

export const getRadarWell = (wellId: string, signal?: AbortSignal) =>
  request<RadarWell>(`/api/v1/radar/wells/${encodeURIComponent(wellId)}`, { signal })

export const getMap = (s: Settings, signal?: AbortSignal) => request<MapResponse>('/api/v1/map', { params: scope(s), signal })

export const uploadLocations = (file: File) =>
  request<{ status: 'imported' | 'skipped'; locations: number; skipped: number }>('/api/v1/locations', {
    method: 'POST',
    params: { fileName: file.name },
    body: file,
    contentType: 'text/csv',
  })
