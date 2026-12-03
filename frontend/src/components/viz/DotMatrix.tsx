import { useRef, useState } from 'react'
import styled from 'styled-components'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { numeric, t } from '../../theme/tokens'

export type DotTone = 'accent' | 'ink' | 'muted'

const Root = styled.div`
  svg { display: block; width: 100%; height: auto; }
  svg g { transition: opacity 0.25s ease; }
  .keys { display: flex; flex-wrap: wrap; gap: 6px 18px; margin-top: 16px; }
  .keys button { display: flex; align-items: baseline; gap: 7px; padding: 0; font-size: 12.5px; color: ${t.c.muted}; }
  .keys button::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: ${t.c.line}; translate: 0 -1px; }
  .keys .accent::before { background: ${t.c.accent}; }
  .keys .ink::before { background: ${t.c.ink}; }
  .keys b { font-size: 14px; font-weight: 600; color: ${t.c.text}; ${numeric} }
`

export interface DotGroup {
  key: string
  label: string
  value: number
  tone: DotTone
}

/**
 * Matriz de pontos: um ponto por item, agrupados por cor, do mais urgente ao menos urgente.
 * Mostra quantidade e proporção de uma vez; passe o mouse num grupo para destacá-lo.
 */
export function DotMatrix({ groups, columns = 28, 'aria-label': aria }: { groups: DotGroup[]; columns?: number; 'aria-label'?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [focus, setFocus] = useState<string | null>(null)
  // Um único SVG com um <g> por grupo: centenas de pontos sem centenas de elementos animados.
  const total = groups.reduce((n, g) => n + g.value, 0)
  const rows = Math.max(1, Math.ceil(total / columns))
  const cell = 10
  const fill: Record<DotTone, string> = { accent: 'var(--accent)', ink: 'var(--ink)', muted: 'var(--line)' }
  let n = 0
  const layers = groups.map((g) => {
    const cx: number[] = []
    const cy: number[] = []
    for (let i = 0; i < g.value; i++, n++) {
      cx.push((n % columns) * cell + cell / 2)
      cy.push(Math.floor(n / columns) * cell + cell / 2)
    }
    // um path com todos os círculos do grupo
    const d = cx.map((x, i) => `M${x - 3.6},${cy[i]}a3.6,3.6 0 1,0 7.2,0a3.6,3.6 0 1,0 -7.2,0`).join('')
    return { g, d }
  })

  useGSAP(
    () => {
      if (prefersReducedMotion() || !ref.current) return
      const clip = ref.current.querySelector('clipPath rect')
      if (clip) gsap.fromTo(clip, { attr: { height: 0 } }, { attr: { height: rows * cell }, duration: 0.9, ease: 'power2.out' })
    },
    { scope: ref, dependencies: [total] },
  )

  const clipId = `dm-${columns}-${total}`
  return (
    <Root ref={ref} onMouseLeave={() => setFocus(null)}>
      <svg viewBox={`0 0 ${columns * cell} ${rows * cell}`} role="img" aria-label={aria ?? groups.map((g) => `${g.label}: ${g.value}`).join(', ')}>
        <defs><clipPath id={clipId}><rect x="0" y="0" width={columns * cell} height={rows * cell} /></clipPath></defs>
        <g clipPath={`url(#${clipId})`}>
          {layers.map(({ g, d }) => (
            <g key={g.key} style={{ opacity: focus && focus !== g.key ? 0.22 : 1 }} onMouseEnter={() => setFocus(g.key)}>
              <path d={d} fill={fill[g.tone]} />
            </g>
          ))}
        </g>
      </svg>
      <div className="keys">
        {groups.map((g) => (
          <button key={g.key} type="button" className={g.tone} onMouseEnter={() => setFocus(g.key)} onFocus={() => setFocus(g.key)} onBlur={() => setFocus(null)}>
            <b>{g.value.toLocaleString('pt-BR')}</b>{g.label}
          </button>
        ))}
      </div>
    </Root>
  )
}
