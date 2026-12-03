import { useLayoutEffect, useState, type RefObject } from 'react'

/** Largura atual de um elemento (atualiza no resize), para desenhar SVG nítido em pixels reais. */
export function useWidth(ref: RefObject<HTMLElement | null>, fallback = 600) {
  const [w, setW] = useState(fallback)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setW(Math.max(120, Math.round(el.getBoundingClientRect().width)))
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return w
}

export type Pt = [number, number]

/** Curva suave (monotônica) passando pelos pontos: não "passa do ponto" entre valores. */
export function smoothPath(pts: Pt[]) {
  const n = pts.length
  if (n < 2) return ''
  if (n === 2) return `M${pts[0]![0]},${pts[0]![1]}L${pts[1]![0]},${pts[1]![1]}`
  const dx: number[] = []
  const m: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1]![0] - pts[i]![0])
    m.push((pts[i + 1]![1] - pts[i]![1]) / (dx[i] || 1))
  }
  const tan: number[] = [m[0]!]
  for (let i = 1; i < n - 1; i++) tan.push(m[i - 1]! * m[i]! <= 0 ? 0 : (m[i - 1]! + m[i]!) / 2)
  tan.push(m[n - 2]!)
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { tan[i] = 0; tan[i + 1] = 0; continue }
    const a = tan[i]! / m[i]!
    const b = tan[i + 1]! / m[i]!
    const s = a * a + b * b
    if (s > 9) { const k = 3 / Math.sqrt(s); tan[i] = k * a * m[i]!; tan[i + 1] = k * b * m[i]! }
  }
  let d = `M${pts[0]![0].toFixed(1)},${pts[0]![1].toFixed(1)}`
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i]!
    const [x1, y1] = pts[i + 1]!
    const h = dx[i]! / 3
    d += `C${(x0 + h).toFixed(1)},${(y0 + tan[i]! * h).toFixed(1)} ${(x1 - h).toFixed(1)},${(y1 - tan[i + 1]! * h).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`
  }
  return d
}

/** Marcas "redondas" de eixo: 0, 1k, 2k… cobrindo o máximo. */
export function niceTicks(max: number, count = 4) {
  if (max <= 0) return [0, 1]
  const raw = max / count
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((k) => k * pow).find((s) => s >= raw) ?? raw
  const out: number[] = []
  for (let v = 0; v <= max + step * 0.001; v += step) out.push(v)
  if (out.at(-1)! < max) out.push(out.at(-1)! + step)
  return out
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
