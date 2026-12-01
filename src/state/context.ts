import { createContext } from 'react'
import type { ParsedFile } from '../domain/anp'
import type { AnpBase, Decision, Decisions, RankedWell, Settings } from '../domain/types'

export interface ImportInput {
  name: string
  parsed: ParsedFile
}

export interface RumaState {
  status: 'loading' | 'ready'
  base: AnpBase | null
  settings: Settings
  operators: { name: string; wells: number }[]
  fields: string[]
  period: string | null
  ranked: RankedWell[]
  decisions: Decisions
  selected: string
  current: RankedWell | undefined
  loadedAt: Date
  select: (id: string) => void
  decide: (id: string, d: Decision) => Promise<boolean>
  undo: (id: string) => Promise<void>
  importFiles: (files: ImportInput[]) => Promise<AnpBase | null>
  updateSettings: (s: Partial<Settings>) => Promise<void>
  deletePeriod: (period: string) => Promise<void>
  clearAll: () => Promise<void>
  reload: () => Promise<void>
}

export const Ctx = createContext<RumaState | null>(null)
