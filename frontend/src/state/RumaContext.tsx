import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { deleteDecision, getFields, getOperators, getParameters, getSummary, putDecision, resetParameters, saveParameters } from '../api/ruma'
import type { ParametersState, QueueSummary } from '../api/types'
import { useToast } from '../components/toast'
import type { DecisionStatus, Settings } from '../domain/types'
import { Ctx, type OperatorOption, type RumaState } from './context'
import { idbDelete, idbGet, idbSet } from './storage'

const K = { settings: 'settings.v2', legacyBase: 'base.v2', legacyDecisions: 'decisions.v2' }
const EMPTY_SETTINGS: Settings = { operator: '', field: '' }

interface LegacyDecision {
  status: DecisionStatus
  note?: string
}

const readSettings = async () => (await idbGet<Settings>(K.settings).catch(() => undefined)) ?? EMPTY_SETTINGS

/**
 * Antes da integração, a base e as decisões ficavam no IndexedDB deste navegador.
 * Na primeira vez que o servidor responde, as decisões são enviadas a ele e os dados locais são apagados.
 * Se o envio falhar por falta de conexão, tudo fica como está e é tentado de novo na próxima carga.
 */
async function migrateLegacyData(): Promise<number> {
  let legacy: Record<string, LegacyDecision> | undefined
  try {
    legacy = await idbGet<Record<string, LegacyDecision>>(K.legacyDecisions)
  } catch {
    return 0
  }
  let sent = 0
  for (const [wellId, d] of Object.entries(legacy ?? {})) {
    const note = d.note?.trim() || 'Registrada neste navegador antes da integração com o servidor.'
    try {
      if (d.status === 'Visitado') await putDecision(wellId, 'Visita marcada', note).catch(() => undefined)
      await putDecision(wellId, d.status, note)
      sent++
    } catch (err) {
      // 404 (poço fora da base) ou 409 (já decidido no servidor): não há o que enviar. Rede: tentar depois.
      if (err instanceof ApiError && err.code === 'NETWORK') throw err
    }
  }
  await Promise.all([idbDelete(K.legacyDecisions), idbDelete(K.legacyBase)]).catch(() => undefined)
  return sent
}

export function RumaProvider({ children }: { children: ReactNode }) {
  const toast = useToast()
  const [status, setStatus] = useState<RumaState['status']>('loading')
  const [error, setError] = useState<string | null>(null)
  const [settings, setSettings] = useState<Settings>(EMPTY_SETTINGS)
  const [operators, setOperators] = useState<OperatorOption[]>([])
  const [fields, setFields] = useState<string[]>([])
  const [summary, setSummary] = useState<QueueSummary | null>(null)
  const [parameters, setParameters] = useState<ParametersState | null>(null)
  const [selected, setSelected] = useState('')
  const [version, setVersion] = useState(0)
  const [loadedAt, setLoadedAt] = useState(() => new Date())

  /** Busca parâmetros, operadoras, campos e o resumo da fila para o escopo pedido (corrigindo escolhas que não existem mais). */
  const load = useCallback(async (wanted: Settings) => {
    try {
      const [ops, params] = await Promise.all([getOperators().then((r) => r.data), getParameters()])
      const operator = ops.some((o) => o.operator === wanted.operator) ? wanted.operator : (ops[0]?.operator ?? '')
      const opFields = operator ? (await getFields(operator)).data : []
      const next = { operator, field: wanted.field && opFields.includes(wanted.field) ? wanted.field : '' }
      const sum = operator ? await getSummary(next) : null
      setParameters(params)
      setOperators(ops.map((o) => ({ name: o.operator, wells: o.wells })))
      setFields(opFields)
      setSettings(next)
      setSummary(sum)
      setError(null)
      setStatus('ready')
      setLoadedAt(new Date())
      setVersion((v) => v + 1)
      idbSet(K.settings, next).catch(() => undefined)
    } catch (err) {
      setError(errorMessage(err))
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      const sent = await migrateLegacyData().catch(() => 0)
      if (sent && alive) toast.info('Decisões enviadas ao servidor', `${sent} decisões deste navegador agora ficam no Ruma e valem para toda a equipe.`)
      if (alive) await load(await readSettings())
    })()
    return () => {
      alive = false
    }
  }, [load, toast])

  /** Depois de uma decisão: o resumo muda (contagens) e as telas abertas buscam de novo. */
  const refreshSummary = async () => {
    try {
      setSummary(await getSummary(settings))
    } catch {
      // O resumo antigo continua na tela; o próximo "Atualizar" tenta de novo.
    }
    setVersion((v) => v + 1)
  }

  const value: RumaState = {
    status,
    error,
    hasData: operators.length > 0,
    settings,
    operators,
    fields,
    summary,
    parameters,
    params: parameters?.values ?? null,
    period: summary?.period ?? null,
    currentId: selected || summary?.firstWellId || null,
    version,
    loadedAt,
    select: setSelected,
    decide: async (wellId, s, note) => {
      try {
        await putDecision(wellId, s, note)
      } catch (err) {
        toast.error('Não foi possível registrar a decisão', errorMessage(err))
        return false
      }
      await refreshSummary()
      return true
    },
    undo: async (wellId) => {
      try {
        await deleteDecision(wellId)
      } catch (err) {
        toast.error('Não foi possível reabrir o alerta', errorMessage(err))
        return false
      }
      await refreshSummary()
      return true
    },
    updateSettings: async (s) => {
      setSelected('')
      await load({ ...settings, ...s })
    },
    reload: () => load(settings),
    saveParameters: async (values) => {
      try {
        setParameters(await saveParameters(values))
      } catch (err) {
        toast.error('Não foi possível salvar os parâmetros', errorMessage(err))
        return false
      }
      // A fila foi recalculada no servidor: resumo, contadores e tabelas buscam de novo.
      await load(settings)
      return true
    },
    resetParameters: async () => {
      try {
        setParameters(await resetParameters())
      } catch (err) {
        toast.error('Não foi possível restaurar os parâmetros', errorMessage(err))
        return false
      }
      await load(settings)
      return true
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
