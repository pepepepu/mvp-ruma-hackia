import { z } from 'zod'
import { HttpError } from '../../shared/http-error.ts'
import { round } from '../production/production.metrics.ts'
import type { EngineParams } from '../queue/queue.engine.ts'
import { DEFAULT_PARAMS, PARAM_DEFINITIONS, type ParamDefinition, type ParamKey, type ParamValues } from './parameters.definitions.ts'
import type { ParametersRepository } from './parameters.repository.ts'

export interface ParametersState {
  values: ParamValues
  defaults: ParamValues
  definitions: readonly ParamDefinition[]
  customized: ParamKey[]
  updatedAt: string | null
}

const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })

/** Valida cada valor enviado: tipo, faixa e inteiro. Chaves desconhecidas são recusadas. */
const changesSchema = z.strictObject(
  Object.fromEntries(
    PARAM_DEFINITIONS.map((d: ParamDefinition) => {
      if (d.type === 'text') return [d.key, z.string().trim().max(d.maxLength, `No máximo ${d.maxLength} caracteres.`).optional()]
      let n = z.number({ error: 'Informe um número.' }).min(d.min, `Entre ${fmt(d.min)} e ${fmt(d.max)}.`).max(d.max, `Entre ${fmt(d.min)} e ${fmt(d.max)}.`)
      if (d.integer) n = n.int('Use um número inteiro.')
      return [d.key, n.transform((v) => round(v, 6)).optional()]
    }),
  ),
)

/** Regras que envolvem mais de um parâmetro, checadas sobre o conjunto final (salvo + alterações). */
function crossRules(v: ParamValues): { param: string; message: string; involves: ParamKey[] }[] {
  const problems: { param: string; message: string; involves: ParamKey[] }[] = []
  if (v.observeDrop >= v.investigateDrop)
    problems.push({ param: 'observeDrop', message: `A queda para observar (${fmt(v.observeDrop)}%) precisa ser menor que a queda para investigar (${fmt(v.investigateDrop)}%).`, involves: ['observeDrop', 'investigateDrop'] })
  if (v.curveMinMonths > v.trendWindow)
    problems.push({ param: 'curveMinMonths', message: `Os meses mínimos para a curva (${fmt(v.curveMinMonths)}) não podem passar da janela da curva (${fmt(v.trendWindow)}).`, involves: ['curveMinMonths', 'trendWindow'] })
  if (v.newMonths > v.youngMonths)
    problems.push({ param: 'newMonths', message: `A idade do poço novo (${fmt(v.newMonths)} meses) não pode passar da idade do poço jovem (${fmt(v.youngMonths)} meses).`, involves: ['newMonths', 'youngMonths'] })
  if (v.uptimeInvestigate >= v.uptimeTarget)
    problems.push({ param: 'uptimeInvestigate', message: `O tempo mínimo de operação (${fmt(v.uptimeInvestigate)}%) precisa ser menor que a meta de operação sem poços parecidos (${fmt(v.uptimeTarget)}%).`, involves: ['uptimeInvestigate', 'uptimeTarget'] })
  return problems
}

/** Converte os valores da tela (10 = 10%) para as unidades do cálculo (−0,1). */
export function toEngineParams(v: ParamValues): EngineParams {
  return {
    barrelPrice: v.barrelPrice,
    lossDays: v.lossDays,
    investigateThreshold: -v.investigateDrop / 100,
    observeThreshold: -v.observeDrop / 100,
    uptimeInvestigate: v.uptimeInvestigate / 100,
    uptimeGap: v.uptimeGap / 100,
    uptimeTarget: v.uptimeTarget / 100,
    downtimeCap: v.downtimeCap,
    waterMargin: v.waterMargin / 100,
    minPeers: v.minPeers,
    peerFactorMin: v.peerFactorMin,
    peerFactorMax: v.peerFactorMax,
    ownFactorMin: v.ownFactorMin,
    ownFactorMax: v.ownFactorMax,
    trendWindow: v.trendWindow,
    curveMinMonths: v.curveMinMonths,
    rateMinUptime: v.rateMinUptime / 100,
    similarBand: v.similarBand,
    trendAlertFactor: 1 - v.trendAlert / 100,
    youngMonths: v.youngMonths,
    newMonths: v.newMonths,
    jumpThreshold: v.jumpThreshold / 100,
    confidenceWeight: v.confidenceWeight,
    typeCurveInvestigate: -v.typeCurveDrop / 100,
  }
}

export const DEFAULT_ENGINE_PARAMS = toEngineParams(DEFAULT_PARAMS)

export function createParametersService(repo: ParametersRepository) {
  const state = (): ParametersState => ({ ...repo.read(), defaults: DEFAULT_PARAMS, definitions: PARAM_DEFINITIONS })

  /** Valida as alterações e devolve o conjunto completo resultante (sem gravar). Lança 400 se algo estiver errado. */
  function merge(raw: unknown): { changes: Partial<ParamValues>; values: ParamValues } {
    const parsed = changesSchema.safeParse(raw ?? {})
    if (!parsed.success)
      throw HttpError.badRequest(
        'Parâmetros inválidos.',
        parsed.error.issues.flatMap((i) =>
          i.code === 'unrecognized_keys'
            ? i.keys.map((k) => ({ param: k, message: 'Parâmetro desconhecido.' }))
            : [{ param: i.path.join('.'), message: i.message }],
        ),
      )
    const changes = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined)) as Partial<ParamValues>
    const values = { ...repo.read().values, ...changes } as ParamValues
    // Só recusa o que a alteração em curso provoca. Um conjunto salvo antes de uma regra existir (ou editado por fora)
    // não pode travar o salvamento de parâmetros que não têm relação com ele.
    const problems = crossRules(values)
      .filter((x) => x.involves.some((k) => k in changes))
      .map(({ param, message }) => ({ param, message }))
    if (problems.length) throw HttpError.badRequest('Parâmetros inválidos.', problems)
    return { changes, values }
  }

  return {
    get: state,
    current: () => repo.read().values,
    merge,
    update(raw: unknown): ParametersState {
      const { changes } = merge(raw)
      if (Object.keys(changes).length) repo.save(changes)
      return state()
    },
    reset(): ParametersState {
      repo.reset()
      return state()
    },
  }
}

export type ParametersService = ReturnType<typeof createParametersService>
