import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { analyze } from '../domain/analysis'
import { fieldsOf, mergeBase, operatorsOf, removePeriod } from '../domain/anp'
import type { AnpBase, Decisions, Settings } from '../domain/types'
import { useToast } from '../components/toast'
import { Ctx, type RumaState } from './context'
import { idbDelete, idbGet, idbSet } from './storage'

const K = { base: 'base.v2', decisions: 'decisions.v2', settings: 'settings.v2' }
const EMPTY_SETTINGS: Settings = { operator: '', field: '' }

interface Stored {
  base: AnpBase | null
  decisions: Decisions
  settings: Settings
}

async function readStored(): Promise<Stored | null> {
  try {
    const [b, d, s] = await Promise.all([idbGet<AnpBase>(K.base), idbGet<Decisions>(K.decisions), idbGet<Settings>(K.settings)])
    return { base: b ?? null, decisions: d ?? {}, settings: s ?? EMPTY_SETTINGS }
  } catch {
    return null
  }
}

function fixSettings(base: AnpBase | null, s: Settings): Settings {
  if (!base) return s
  const ops = operatorsOf(base)
  const operator = ops.some((o) => o.name === s.operator) ? s.operator : (ops[0]?.name ?? '')
  const field = s.field && fieldsOf(base, operator).includes(s.field) ? s.field : ''
  return { operator, field }
}

export function RumaProvider({ children }: { children: ReactNode }) {
  const toast = useToast()
  const [status, setStatus] = useState<'loading' | 'ready'>('loading')
  const [base, setBase] = useState<AnpBase | null>(null)
  const [decisions, setDecisions] = useState<Decisions>({})
  const [settings, setSettings] = useState<Settings>(EMPTY_SETTINGS)
  const [selected, setSelected] = useState('')
  const [loadedAt, setLoadedAt] = useState(() => new Date())

  const apply = useCallback((r: Stored | null) => {
    if (r) {
      setBase(r.base)
      setDecisions(r.decisions)
      setSettings(fixSettings(r.base, r.settings))
    } else toast.error('Não foi possível ler os dados salvos', 'O navegador bloqueou o armazenamento local. Tente sair da navegação anônima.')
    setLoadedAt(new Date())
    setStatus('ready')
  }, [toast])

  useEffect(() => {
    let alive = true
    readStored().then((r) => alive && apply(r))
    return () => {
      alive = false
    }
  }, [apply])

  const save = useCallback(
    async (key: string, value: unknown) => {
      try {
        await idbSet(key, value)
        return true
      } catch {
        toast.error('O navegador não conseguiu salvar', 'Libere espaço ou saia da navegação anônima e tente de novo.')
        return false
      }
    },
    [toast],
  )

  const ranked = useMemo(() => (base && settings.operator ? analyze(base, settings) : []), [base, settings])
  const operators = useMemo(() => (base ? operatorsOf(base) : []), [base])
  const fields = useMemo(() => (base && settings.operator ? fieldsOf(base, settings.operator) : []), [base, settings.operator])

  const applySettings = async (next: Settings, b = base) => {
    const fixed = fixSettings(b, next)
    setSettings(fixed)
    setSelected('')
    await save(K.settings, fixed)
    return fixed
  }

  const value: RumaState = {
    status,
    base,
    settings,
    operators,
    fields,
    period: base?.periods.at(-1) ?? null,
    ranked,
    decisions,
    selected,
    current: ranked.find((r) => r.id === selected) ?? ranked[0],
    loadedAt,
    select: setSelected,
    decide: async (id, d) => {
      const next = { ...decisions, [id]: { ...d, period: base?.periods.at(-1), at: new Date().toISOString() } }
      setDecisions(next)
      return save(K.decisions, next)
    },
    undo: async (id) => {
      const next = { ...decisions }
      delete next[id]
      setDecisions(next)
      await save(K.decisions, next)
    },
    importFiles: async (files) => {
      let next = base
      for (const f of files) next = mergeBase(next, f.parsed, f.name)
      if (!next) return null
      setBase(next)
      setLoadedAt(new Date())
      const ok = await save(K.base, next)
      await applySettings(settings, next)
      return ok ? next : null
    },
    updateSettings: async (s) => {
      await applySettings({ ...settings, ...s })
    },
    deletePeriod: async (period) => {
      if (!base) return
      const next = removePeriod(base, period)
      setBase(next)
      if (next) await save(K.base, next)
      else await idbDelete(K.base)
      await applySettings(settings, next)
    },
    clearAll: async () => {
      setBase(null)
      setDecisions({})
      setSettings(EMPTY_SETTINGS)
      await Promise.all([idbDelete(K.base), idbDelete(K.decisions), idbDelete(K.settings)])
    },
    reload: async () => apply(await readStored()),
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
