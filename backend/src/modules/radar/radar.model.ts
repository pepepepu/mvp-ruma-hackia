import { bswOf, uptimeOf } from '../production/production.metrics.ts'
import { rateOf, type AlertState, type EngineParams, type RankedWell } from '../queue/queue.engine.ts'

export const FEATURES = [
  { key: 'dev', label: 'Vazão abaixo do esperado' },
  { key: 'devMissing', label: 'Sem curva de referência' },
  { key: 'uptimeGap', label: 'Operação abaixo do normal dos parecidos' },
  { key: 'uptimeDrop', label: 'Queda no tempo produzindo' },
  { key: 'bsw', label: 'Muita água no fluido' },
  { key: 'bswRise', label: 'Água subindo' },
  { key: 'rateChange', label: 'Vazão caindo no último mês' },
  { key: 'rateChangeBefore', label: 'Vazão caindo há dois meses' },
  { key: 'decline', label: 'Curva de declínio acentuada' },
  { key: 'observe', label: 'Já está em Observar' },
  { key: 'lowConfidence', label: 'Poço novo ou curva incerta' },
  { key: 'shortMonths', label: 'Meses recentes com pouca operação' },
  { key: 'size', label: 'Poço de vazão alta' },
  { key: 'wasInvestigated', label: 'Esteve em Investigar no mês anterior' },
  { key: 'lossShare', label: 'Perda relevante frente ao esperado' },
  { key: 'volatility', label: 'Vazão instável nos últimos meses' },
  { key: 'alertHistory', label: 'Entrou em alerta em meses anteriores' },
] as const

export type FeatureKey = (typeof FEATURES)[number]['key']
export type FeatureVector = number[]

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const logRatio = (a: number | null, b: number | null) => (a !== null && b !== null && a > 0 && b > 0 ? clamp(Math.log(a / b), -2, 2) : 0)

export function isCandidate(r: RankedWell): boolean {
  return r.petroleum > 0 && r.state !== 'Investigar' && r.state !== 'Sem referência'
}

export function featuresOf(r: RankedWell, periods: string[], pastStates: (AlertState | null)[], p: EngineParams): FeatureVector {
  const previousState = pastStates.at(-1) ?? null
  const w = r.well
  const q = periods.length - 1
  const at = (i: number) => (i >= 0 ? w.months[periods[i]!] : undefined)
  const rateAt = (i: number) => (i >= 0 ? (rateOf(at(i), periods[i]!)?.rate ?? null) : null)
  const uptimeAt = (i: number) => {
    const m = at(i)
    return m ? uptimeOf(m.hours, periods[i]!) : 0
  }
  const bswAt = (i: number) => {
    const m = at(i)
    return m ? bswOf(m.petroleum, m.water) : null
  }
  let short = 0
  for (let i = q; i > q - 3 && i >= 0; i--) if (uptimeAt(i) < p.rateMinUptime) short++
  const changes: number[] = []
  for (let i = q; i > q - 6 && i >= 1; i--) {
    const a = rateAt(i)
    const b = rateAt(i - 1)
    if (a !== null && b !== null && a > 0 && b > 0) changes.push(logRatio(a, b))
  }
  const avg = changes.reduce((x, y) => x + y, 0) / Math.max(changes.length, 1)
  const volatility = changes.length > 1 ? Math.sqrt(changes.reduce((x, y) => x + (y - avg) ** 2, 0) / changes.length) : 0
  const recent = pastStates.slice(-6)
  const alerts = recent.filter((s) => s === 'Investigar').length / Math.max(recent.length, 1)
  const bswNow = bswAt(q)
  const bswBefore = bswAt(q - 1)
  const values: Record<FeatureKey, number> = {
    dev: r.dev === null ? 0 : clamp(-r.dev, -1, 1),
    devMissing: r.dev === null ? 1 : 0,
    uptimeGap: clamp(r.targetUptime - r.uptime, -1, 1),
    uptimeDrop: clamp(uptimeAt(q - 1) - uptimeAt(q), -1, 1),
    bsw: bswNow ?? 0,
    bswRise: bswNow !== null && bswBefore !== null ? clamp(bswNow - bswBefore, -1, 1) : 0,
    rateChange: -logRatio(rateAt(q), rateAt(q - 1)),
    rateChangeBefore: -logRatio(rateAt(q - 1), rateAt(q - 2)),
    decline: r.ownFactor === null ? 0 : clamp(1 - r.ownFactor, 0, 1),
    observe: r.state === 'Observar' ? 1 : 0,
    lowConfidence: r.confianca === 'baixa' ? 1 : 0,
    shortMonths: short / 3,
    size: Math.log1p(r.petroleum),
    wasInvestigated: previousState === 'Investigar' ? 1 : 0,
    lossShare: r.expected && r.expected > 0 ? clamp(r.lossBbl / r.expected, 0, 1) : 0,
    volatility: clamp(volatility, 0, 2),
    alertHistory: alerts,
  }
  return FEATURES.map((f) => values[f.key])
}

export interface Sample {
  x: FeatureVector
  y: 0 | 1
}

export interface LogisticModel {
  mean: number[]
  scale: number[]
  weights: number[]
  bias: number
}

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z))

export function standardizer(samples: Sample[]): { mean: number[]; scale: number[] } {
  const n = samples.length
  const d = samples[0]?.x.length ?? 0
  const mean = new Array<number>(d).fill(0)
  const scale = new Array<number>(d).fill(0)
  for (const s of samples) for (let j = 0; j < d; j++) mean[j]! += s.x[j]! / n
  for (const s of samples) for (let j = 0; j < d; j++) scale[j]! += (s.x[j]! - mean[j]!) ** 2 / n
  return { mean, scale: scale.map((v) => (v > 1e-12 ? Math.sqrt(v) : 1)) }
}

export function train(samples: Sample[], { epochs = 300, rate = 0.5, l2 = 1e-3 } = {}): LogisticModel {
  const { mean, scale } = standardizer(samples)
  const d = mean.length
  const xs = samples.map((s) => s.x.map((v, j) => (v - mean[j]!) / scale[j]!))
  const positives = samples.filter((s) => s.y === 1).length
  const pw = positives > 0 ? (samples.length - positives) / positives : 1
  const weights = new Array<number>(d).fill(0)
  let bias = 0
  const n = samples.length
  for (let e = 0; e < epochs; e++) {
    const grad = new Array<number>(d).fill(0)
    let gb = 0
    let wsum = 0
    for (let i = 0; i < n; i++) {
      const x = xs[i]!
      let z = bias
      for (let j = 0; j < d; j++) z += weights[j]! * x[j]!
      const y = samples[i]!.y
      const sw = y === 1 ? pw : 1
      const err = (sigmoid(z) - y) * sw
      for (let j = 0; j < d; j++) grad[j]! += err * x[j]!
      gb += err
      wsum += sw
    }
    for (let j = 0; j < d; j++) weights[j]! -= rate * (grad[j]! / wsum + l2 * weights[j]!)
    bias -= rate * (gb / wsum)
  }
  return { mean, scale, weights, bias }
}

export function score(model: LogisticModel, x: FeatureVector): number {
  let z = model.bias
  for (let j = 0; j < x.length; j++) z += model.weights[j]! * ((x[j]! - model.mean[j]!) / model.scale[j]!)
  return sigmoid(z)
}

export function contributions(model: LogisticModel, x: FeatureVector): number[] {
  return x.map((v, j) => model.weights[j]! * ((v - model.mean[j]!) / model.scale[j]!))
}

export function auc(scores: number[], labels: (0 | 1)[]): number | null {
  const order = scores.map((s, i) => [s, labels[i]!] as const).sort((a, b) => a[0] - b[0])
  let pos = 0
  let neg = 0
  let rankSum = 0
  let i = 0
  while (i < order.length) {
    let j = i
    while (j + 1 < order.length && order[j + 1]![0] === order[i]![0]) j++
    const avg = (i + j) / 2 + 1
    for (let k = i; k <= j; k++) if (order[k]![1] === 1) rankSum += avg
    i = j + 1
  }
  for (const [, y] of order) y === 1 ? pos++ : neg++
  if (!pos || !neg) return null
  return (rankSum - (pos * (pos + 1)) / 2) / (pos * neg)
}

export function precisionAt(scores: number[], labels: (0 | 1)[], k: number): { precision: number; recall: number } {
  const order = scores.map((s, i) => [s, labels[i]!] as const).sort((a, b) => b[0] - a[0])
  const top = order.slice(0, k)
  const hits = top.filter(([, y]) => y === 1).length
  const total = labels.filter((y) => y === 1).length
  return { precision: top.length ? hits / top.length : 0, recall: total ? hits / total : 0 }
}
