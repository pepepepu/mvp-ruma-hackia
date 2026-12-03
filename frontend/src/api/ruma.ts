/** Uma função por rota do backend. Nenhum componente chama fetch direto: tudo passa por aqui. */
import type { DecisionStatus, Settings } from '../domain/types'
import { apiUrl, request } from './client'
import type {
  Decision,
  IdleAreas,
  IdleConfidence,
  IdleDecision,
  IdleDecisionStatus,
  IdleDetail,
  IdleLayer,
  IdlePage,
  ImportResult,
  MapResponse,
  NeighborsResponse,
  OperatorSummary,
  ParametersState,
  ParameterValues,
  PeriodSummary,
  QueueImpact,
  QueuePage,
  QueueSummary,
  QueueWellDetail,
  RadarLevel,
  RadarPage,
  StatusFilter,
  WellOption,
} from './types'

/** Escopo da fila: operadora e, opcionalmente, campo (o campo vazio não vai na URL). */
const scope = (s: Settings) => ({ operator: s.operator, field: s.field || undefined })

export interface QueueQuery {
  status?: StatusFilter
  search?: string
  filterField?: string
  sort?: 'loss' | 'dev'
  dir?: 'asc' | 'desc'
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
    params: { ...scope(s), status: q.status === 'all' ? undefined : q.status, search: q.search, filterField: q.filterField, sort: q.sort, dir: q.sort ? q.dir : undefined, page: q.page, pageSize: q.pageSize },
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


/** Radar do próximo mês: chance de cada poço entrar em alerta no mês seguinte. */
export const getRadar = (s: Settings, q: { page?: number; pageSize?: number; level?: RadarLevel } = {}, signal?: AbortSignal) =>
  request<RadarPage>('/api/v1/radar', { params: { ...scope(s), ...q }, signal })

/** Série mensal do escopo (R$ em risco, parte em Investigar e quantos poços em Investigar). Poucos KB. */
export const getTrend = (s: Settings, signal?: AbortSignal) =>
  request<{ meta: { operator: string; field: string; period: string | null }; data: { period: string; loss: number; investigateLoss: number; investigate: number }[] }>('/api/v1/trend', { params: scope(s), signal })

export const getMap = (s: Settings, signal?: AbortSignal) => request<MapResponse>('/api/v1/map', { params: scope(s), signal })

export const uploadLocations = (file: File) =>
  request<{ status: 'imported' | 'skipped'; locations: number; skipped: number }>('/api/v1/locations', {
    method: 'POST',
    params: { fileName: file.name },
    body: file,
    contentType: 'text/csv',
  })

/** Escopo dos poços parados: a operadora (modo "Minha operadora") ou um campo/bacia de qualquer operadora. */
export interface IdleScope {
  operator?: string
  field?: string
  basin?: string
}

export interface IdleQuery {
  layer: IdleLayer
  status: 'active' | 'discarded' | 'all'
  confidence?: IdleConfidence
  search?: string
  sort?: 'score' | 'revenue' | 'idle'
  page: number
  pageSize: number
}

export const getIdle = (scope: IdleScope, q: IdleQuery, signal?: AbortSignal) =>
  request<IdlePage>('/api/v1/idle', { params: { ...scope, ...q, sort: q.sort === 'score' ? undefined : q.sort }, signal })

export const getIdleWell = (wellId: string, signal?: AbortSignal) =>
  request<IdleDetail>(`/api/v1/idle/wells/${encodeURIComponent(wellId)}`, { signal })

export const getIdleAreas = (signal?: AbortSignal) => request<IdleAreas>('/api/v1/idle/areas', { signal })

export const getIdleIds = (operator: string, signal?: AbortSignal) => request<{ data: string[] }>('/api/v1/idle/ids', { params: { operator }, signal })

export const putIdleDecision = (wellId: string, status: IdleDecisionStatus, note: string) =>
  request<IdleDecision>(`/api/v1/idle/decisions/${encodeURIComponent(wellId)}`, { method: 'PUT', json: { status, note } })

export const deleteIdleDecision = (wellId: string) => request<void>(`/api/v1/idle/decisions/${encodeURIComponent(wellId)}`, { method: 'DELETE' })
