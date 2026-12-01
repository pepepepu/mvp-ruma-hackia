import { createContext } from 'react'
import type { QueueSummary } from '../api/types'
import type { DecisionStatus, Settings } from '../domain/types'

export interface OperatorOption {
  name: string
  wells: number
}

/**
 * Estado global da interface. Os dados vêm do backend; aqui ficam só a escolha da operadora/campo,
 * o poço selecionado e o resumo da fila (usado por várias telas ao mesmo tempo).
 * Listas grandes (fila, poços, vizinhos) são buscadas por cada tela, paginadas, com useApiData.
 */
export interface RumaState {
  /** loading: primeira carga; error: backend inacessível ou com erro. */
  status: 'loading' | 'ready' | 'error'
  error: string | null
  /** O servidor tem pelo menos um mês de produção. */
  hasData: boolean
  settings: Settings
  operators: OperatorOption[]
  fields: string[]
  summary: QueueSummary | null
  /** Mês da fila (o mais recente do banco). */
  period: string | null
  /** Poço escolhido pelo usuário, ou o primeiro da fila. */
  currentId: string | null
  /** Muda depois de cada alteração (decisão, importação): as telas usam como dependência para buscar de novo. */
  version: number
  loadedAt: Date
  select: (wellId: string) => void
  decide: (wellId: string, status: DecisionStatus, note: string) => Promise<boolean>
  undo: (wellId: string) => Promise<boolean>
  updateSettings: (s: Partial<Settings>) => Promise<void>
  /** Recarrega operadoras, campos e resumo (botão "Atualizar" e depois de importar ou remover meses). */
  reload: () => Promise<void>
}

export const Ctx = createContext<RumaState | null>(null)
