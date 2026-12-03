import { useRef, useState, type ReactNode } from 'react'
import styled from 'styled-components'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { numeric, t } from '../../theme/tokens'
import { useSlidingIndicator } from '../ui/useSlidingIndicator'

export interface Stem {
  key: string
  /** Texto curto dentro do círculo da base (ex.: "1º", "out"). */
  label: ReactNode
  value: number | null
  /** Valor formatado mostrado no balão do item ativo. */
  display: ReactNode
  /** Descrição acessível e segunda linha do balão. */
  caption?: string
  /** Esmaecido (ex.: meses fora do ajuste da curva). */
  dim?: boolean
  /** Pede atenção: o ponto ganha o acento. */
  flag?: boolean
}

export interface StemChartProps {
  items: Stem[]
  /** Item em destaque (cápsula + balão). Sem ele, vale o último. */
  activeKey?: string | null
  onSelect?: (key: string) => void
  height?: number
  /** Linha tracejada sobre as hastes (ex.: curva de declínio), alinhada a `items`. */
  overlay?: (number | null)[]
  /** Valor esperado do último item: anel vazado e o trecho da perda no acento. */
  expected?: number | null
  /** Barras claras ao fundo (ex.: água), com escala própria. */
  background?: (number | null)[]
  'aria-label'?: string
}

const LABEL = 38
const GAP = 12

const Root = styled.div<{ $h: number }>`
  position: relative;
  height: ${(p) => p.$h}px;
  display: flex;
  user-select: none;
  .capsule {
    position: absolute;
    left: 0;
    top: 0;
    border-radius: ${t.radius.pill};
    background: linear-gradient(to bottom, transparent 0%, ${t.c.canvas} 38%, ${t.c.sunken} 100%);
    opacity: 0;
    pointer-events: none;
  }
  svg.overlay { position: absolute; inset: 0 0 ${LABEL + GAP}px 0; width: 100%; height: calc(100% - ${LABEL + GAP}px); overflow: visible; pointer-events: none; }
`
const Col = styled.button<{ $dim: boolean }>`
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  height: 100%;
  border-radius: ${t.radius.pill};
  cursor: pointer;
  opacity: ${(p) => (p.$dim ? 0.38 : 1)};
  transition: opacity 0.25s ease;
  &:focus-visible { outline-offset: -2px; }
  .plot { position: absolute; left: 0; right: 0; top: 0; bottom: ${LABEL + GAP}px; }
  .bg { position: absolute; left: 50%; bottom: 0; width: min(16px, 40%); translate: -50% 0; border-radius: 6px 6px 0 0; background: ${t.c.sunken}; transform-origin: bottom; }
  .stem { position: absolute; left: 50%; bottom: 0; width: 1.5px; translate: -50% 0; border-radius: 2px; background: ${t.c.line}; transform-origin: bottom; }
  .dot { position: absolute; left: 50%; width: 11px; height: 11px; translate: -50% 50%; border-radius: 50%; background: ${t.c.text2}; box-shadow: 0 0 0 3px ${t.c.surface}; }
  .dot.flag { background: ${t.c.accent}; }
  .ring { position: absolute; left: 50%; width: 11px; height: 11px; translate: -50% 50%; border-radius: 50%; border: 2px solid ${t.c.muted}; background: ${t.c.surface}; }
  .gap { position: absolute; left: 50%; width: 3px; translate: -50% 0; border-radius: 3px; background: ${t.c.accent}; }
  .mark { position: absolute; left: 50%; width: 7px; height: 7px; translate: -50% 50%; border-radius: 50%; border: 1.5px solid ${t.c.muted}; background: ${t.c.surface}; }
  .label {
    position: absolute;
    left: 50%;
    bottom: 0;
    translate: -50% 0;
    display: grid;
    place-items: center;
    width: min(${LABEL}px, 100%);
    aspect-ratio: 1;
    border-radius: 50%;
    background: ${t.c.sunken};
    color: ${t.c.text2};
    font-size: 11.5px;
    font-weight: 600;
    transition: background 0.25s ease, color 0.25s ease;
  }
  &[data-active='true'] .label { background: ${t.c.ink}; color: ${t.c.onInk}; }
  &[data-active='true'] .stem { background: ${t.c.subtle}; }
  .tip {
    position: absolute;
    left: 50%;
    translate: -50% -100%;
    z-index: 2;
    padding: 7px 12px;
    border-radius: ${t.radius.pill};
    background: ${t.c.ink};
    color: ${t.c.onInk};
    font-size: 13px;
    font-weight: 600;
    letter-spacing: -0.01em;
    white-space: nowrap;
    text-align: center;
    line-height: 1.2;
    ${numeric}
    pointer-events: none;
  }
  .tip.start { left: 0; translate: 0 -100%; }
  .tip.end { left: auto; right: 0; translate: 0 -100%; }
  .tip small { display: block; font-size: 10.5px; font-weight: 500; opacity: 0.7; letter-spacing: 0; }
`

/**
 * Gráfico de hastes (pirulito): cada item é uma haste com um ponto no valor e um círculo na base.
 * O item ativo ganha uma cápsula de fundo, o círculo em grafite e um balão com o valor.
 */
export function StemChart({ items, activeKey, onSelect, height = 280, overlay, expected = null, background, 'aria-label': label }: StemChartProps) {
  const root = useRef<HTMLDivElement>(null)
  const capsule = useRef<HTMLSpanElement>(null)
  const [hover, setHover] = useState<string | null>(null)
  const active = hover ?? activeKey ?? items.at(-1)?.key ?? null
  const max = Math.max(1e-9, ...items.map((i) => i.value ?? 0), ...(overlay ?? []).map((v) => v ?? 0), expected ?? 0) * 1.08
  const bgMax = Math.max(1e-9, ...(background ?? []).map((v) => v ?? 0))
  const pct = (v: number) => `${(v / max) * 100}%`
  const tipSpace = 46
  const plotH = height - LABEL - GAP - tipSpace
  const signature = items.map((i) => i.key + ':' + (i.value ?? '')).join('|')

  useSlidingIndicator(root, capsule, '[data-active="true"]', signature)

  useGSAP(
    () => {
      if (prefersReducedMotion() || !root.current) return
      const q = gsap.utils.selector(root)
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } })
      tl.fromTo(q('.bg'), { scaleY: 0 }, { scaleY: 1, duration: 0.7, stagger: 0.03 }, 0)
        .fromTo(q('.stem'), { scaleY: 0 }, { scaleY: 1, duration: 0.8, stagger: 0.045 }, 0.05)
        .fromTo(q('.dot, .ring, .mark'), { autoAlpha: 0, scale: 0.2 }, { autoAlpha: 1, scale: 1, duration: 0.45, stagger: 0.03, ease: 'back.out(2)' }, 0.35)
        .fromTo(q('.gap'), { scaleY: 0, transformOrigin: 'top' }, { scaleY: 1, duration: 0.5 }, 0.7)
        .fromTo(q('.label'), { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.03 }, 0)
      const path = root.current.querySelector<SVGPathElement>('svg.overlay path')
      if (path) {
        const len = path.getTotalLength()
        tl.fromTo(path, { strokeDashoffset: len, strokeDasharray: `${len} ${len}` }, { strokeDashoffset: 0, duration: 1, ease: 'power2.inOut', clearProps: 'strokeDasharray,strokeDashoffset' }, 0.3)
      }
    },
    { dependencies: [signature], scope: root },
  )

  useGSAP(
    () => {
      if (prefersReducedMotion() || !root.current) return
      const tip = root.current.querySelector('.tip')
      if (tip) gsap.fromTo(tip, { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.3, ease: 'power3.out' })
    },
    { dependencies: [active], scope: root },
  )

  // Linha sobre as hastes: coordenadas em % da área do gráfico (o SVG estica, o traço não).
  const n = items.length
  const overlayPath = overlay
    ?.map((v, i) => (v === null ? null : `${((i + 0.5) / n) * 100} ${100 - (v / max) * 100}`))
    .reduce<string[]>((acc, pt) => (pt === null ? acc : [...acc, (acc.length ? 'L' : 'M') + pt]), [])
    .join(' ')

  return (
    <Root ref={root} $h={height} role="group" aria-label={label} onMouseLeave={() => setHover(null)}>
      <span ref={capsule} className="capsule" aria-hidden />
      {overlayPath && (
        <svg className="overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden style={{ top: tipSpace, height: plotH }}>
          <path d={overlayPath} fill="none" stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      {items.map((it, i) => {
        const isActive = it.key === active
        const v = it.value ?? 0
        const last = i === n - 1
        const exp = last && expected !== null ? expected : null
        const curve = overlay?.[i] ?? null
        return (
          <Col
            key={it.key}
            type="button"
            $dim={!!it.dim}
            data-active={isActive}
            aria-pressed={onSelect ? isActive : undefined}
            aria-label={it.caption ?? String(it.key)}
            onMouseEnter={() => setHover(it.key)}
            onFocus={() => setHover(it.key)}
            onBlur={() => setHover(null)}
            onClick={() => onSelect?.(it.key)}
          >
            <span className="plot" style={{ top: tipSpace }}>
              {background?.[i] ? <span className="bg" style={{ height: `${((background[i] ?? 0) / bgMax) * 55}%` }} /> : null}
              {it.value !== null && <span className="stem" style={{ height: pct(v) }} />}
              {curve !== null && !last && <span className="mark" style={{ bottom: pct(curve) }} />}
              {exp !== null && exp > v && <span className="gap" style={{ bottom: pct(v), height: `${((exp - v) / max) * 100}%` }} />}
              {exp !== null && <span className="ring" style={{ bottom: pct(exp) }} />}
              {it.value !== null && <span className={'dot' + (it.flag ? ' flag' : '')} style={{ bottom: pct(v) }} />}
              {isActive && (
                <span className={'tip' + (i === 0 ? ' start' : i === items.length - 1 ? ' end' : '')} style={{ bottom: `calc(${pct(Math.max(v, exp ?? 0))} + 18px)` }}>
                  {it.display}
                  {it.caption && <small>{it.caption}</small>}
                </span>
              )}
            </span>
            <span className="label">{it.label}</span>
          </Col>
        )
      })}
    </Root>
  )
}
