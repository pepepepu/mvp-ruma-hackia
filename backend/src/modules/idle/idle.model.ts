/**
 * Modelo do potencial de reativação: regressão linear com regularização (ridge), sem dependências.
 * Aprende log(vazão na volta ÷ vazão antes de parar) a partir dos casos reais de poço que voltou (RN-84).
 * Só é usado quando, no teste, erra menos que a referência ingênua (a mediana das razões de retorno).
 */

export interface RidgeModel {
  mean: number[]
  scale: number[]
  weights: number[]
  bias: number
}

/** Resolve A·x = b por eliminação de Gauss com pivoteamento parcial (A é pequena: um lado por sinal). */
function solve(a: number[][], b: number[]): number[] {
  const n = b.length
  const m = a.map((row, i) => [...row, b[i]!])
  for (let c = 0; c < n; c++) {
    let pivot = c
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[pivot]![c]!)) pivot = r
    ;[m[c], m[pivot]] = [m[pivot]!, m[c]!]
    const d = m[c]![c]!
    if (Math.abs(d) < 1e-12) continue
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = m[r]![c]! / d
      if (f) for (let k = c; k <= n; k++) m[r]![k]! -= f * m[c]![k]!
    }
  }
  return m.map((row, i) => (Math.abs(row[i]!) < 1e-12 ? 0 : row[n]! / row[i]!))
}

/**
 * Ajusta o modelo por mínimos quadrados ponderados. Os sinais são padronizados (média 0, desvio 1) e a penalidade é
 * `lambda` × soma dos pesos, para que a força da regularização não dependa do tamanho da base.
 */
export function fitRidge(xs: number[][], ys: number[], lambda = 1, weights?: number[]): RidgeModel {
  const n = xs.length
  const d = xs[0]?.length ?? 0
  const w = weights ?? xs.map(() => 1)
  const total = w.reduce((a, v) => a + v, 0) || 1
  const mean = new Array<number>(d).fill(0)
  const scale = new Array<number>(d).fill(0)
  for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) mean[j]! += (w[i]! * xs[i]![j]!) / total
  for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) scale[j]! += (w[i]! * (xs[i]![j]! - mean[j]!) ** 2) / total
  for (let j = 0; j < d; j++) scale[j] = scale[j]! > 1e-12 ? Math.sqrt(scale[j]!) : 1
  const bias = ys.reduce((a, y, i) => a + w[i]! * y, 0) / total
  const a = Array.from({ length: d }, () => new Array<number>(d).fill(0))
  const b = new Array<number>(d).fill(0)
  for (let i = 0; i < n; i++) {
    const z = xs[i]!.map((v, j) => (v - mean[j]!) / scale[j]!)
    const y = ys[i]! - bias
    for (let j = 0; j < d; j++) {
      b[j]! += w[i]! * z[j]! * y
      for (let k = j; k < d; k++) a[j]![k]! += w[i]! * z[j]! * z[k]!
    }
  }
  for (let j = 0; j < d; j++) {
    for (let k = 0; k < j; k++) a[j]![k] = a[k]![j]!
    a[j]![j]! += lambda * total
  }
  return { mean, scale, weights: d ? solve(a, b) : [], bias }
}

/**
 * Regressão pela mediana (erro absoluto) com regularização, por mínimos quadrados reponderados: cada caso pesa
 * 1 ÷ |erro|. A razão de retorno tem caudas longas (poço que volta com 1/10 ou 5× a vazão), e a mediana não se
 * deixa puxar por elas como a média. É também o que o "erro típico" mede.
 */
export function fitMedianRidge(xs: number[][], ys: number[], lambda = MODEL_LAMBDA, iterations = 30): RidgeModel {
  let model = fitRidge(xs, ys, lambda)
  for (let t = 0; t < iterations; t++) {
    const weights = xs.map((x, i) => 1 / Math.max(Math.abs(ys[i]! - predict(model, x)), 0.05))
    model = fitRidge(xs, ys, lambda, weights)
  }
  return model
}

/** Regularização escolhida no teste com os dados de nov/2025 a out/2026 (docs/regras-de-negocio.md, RN-84). */
export const MODEL_LAMBDA = 2

export function predict(m: RidgeModel, x: number[]): number {
  let y = m.bias
  for (let j = 0; j < x.length; j++) y += m.weights[j]! * ((x[j]! - m.mean[j]!) / m.scale[j]!)
  return y
}

/** Quanto cada sinal empurrou a previsão para cima (positivo) ou para baixo, em log. */
export function contributions(m: RidgeModel, x: number[]): number[] {
  return x.map((v, j) => m.weights[j]! * ((v - m.mean[j]!) / m.scale[j]!))
}

/**
 * Erros de previsão fora da amostra: cada caso é previsto por um modelo treinado sem ele (validação cruzada em
 * `folds` partes). Servem para a faixa pessimista/otimista, que assim reflete o erro real e não o do treino.
 */
export function crossValidatedResiduals(xs: number[][], ys: number[], fit: (xs: number[][], ys: number[]) => RidgeModel, folds = 5): number[] {
  if (xs.length < folds * 2) return []
  const out: number[] = []
  for (let f = 0; f < folds; f++) {
    const trainX: number[][] = []
    const trainY: number[] = []
    const testI: number[] = []
    xs.forEach((x, i) => {
      if (i % folds === f) testI.push(i)
      else {
        trainX.push(x)
        trainY.push(ys[i]!)
      }
    })
    const m = fit(trainX, trainY)
    for (const i of testI) out.push(ys[i]! - predict(m, xs[i]!))
  }
  return out
}

/** Mediana do erro absoluto: o "erro típico" em log. */
export function medianAbs(values: number[]): number | null {
  if (!values.length) return null
  const s = values.map(Math.abs).sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2
}
