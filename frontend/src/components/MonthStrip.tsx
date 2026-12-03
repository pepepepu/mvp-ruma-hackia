import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import styled from 'styled-components'
import { moneyShort, monthShort } from '../domain/format'
import { MOBILE, theme as t } from '../theme/tokens'
import { Icon } from './Icon'

const WINDOW = 12
const INITIALS = 'jfmamjjasond'

const Root = styled.div`
  flex: 1 1 320px;
  min-width: 0;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  grid-template-areas: 'nav strip play';
  align-items: center;
  gap: 6px 12px;

  .nav { grid-area: nav; display: flex; align-items: center; gap: 2px; }
  .nav button, .play, .fold { width: 34px; height: 34px; padding: 0; display: grid; place-items: center; border-radius: 10px; }
  .month { min-width: 62px; text-align: center; font-weight: 700; font-size: 14px; color: ${t.color.text}; font-variant-numeric: tabular-nums; }
  .play { grid-area: play; }
  .fold { display: none; }

  .strip {
    grid-area: strip;
    min-width: 0;
    min-height: 44px;
    display: grid;
    grid-template-columns: repeat(var(--n), minmax(0, 1fr));
    gap: 4px;
    cursor: pointer;
    touch-action: none;
    user-select: none;
    border-radius: 8px;
    outline: none;
  }
  .strip:focus-visible { box-shadow: 0 0 0 2px ${t.color.primary}; }
  .col { display: grid; grid-template-rows: 32px auto; justify-items: center; align-items: end; min-width: 0; }
  .bar {
    width: 100%;
    max-width: 22px;
    min-height: 4px;
    border-radius: 4px 4px 2px 2px;
    background: color-mix(in srgb, ${t.color.primary} 28%, ${t.color.surface});
    transition: height 0.25s ease, background 0.15s ease;
  }
  .col[data-sel='true'] .bar { background: ${t.color.primary}; }
  .col:hover .bar { background: color-mix(in srgb, ${t.color.primary} 55%, ${t.color.surface}); }
  .col[data-sel='true']:hover .bar { background: ${t.color.primary}; }
  .tick { height: 12px; margin-top: 3px; font-size: 10.5px; line-height: 12px; text-transform: uppercase; color: ${t.color.muted}; white-space: nowrap; }
  .col[data-sel='true'] .tick { color: ${t.color.text}; font-weight: 700; }
  .tick .yr { font-weight: 600; }

  /* No celular o rótulo do mês fica só no destaque; a faixa mostra o ano em janeiro. */
  ${MOBILE} {
    grid-template-areas: 'nav fold play' 'strip strip strip';
    grid-template-columns: minmax(0, 1fr) auto auto;
    gap: 6px 8px;
    .nav { justify-content: flex-start; }
    .fold { display: grid; }
    .tick .letter { display: none; }
    .col { grid-template-rows: 28px auto; }
    &[data-folded='true'] { grid-template-areas: 'nav fold play'; }
    &[data-folded='true'] .strip { display: none; }
  }
`

type Props = {
  periods: string[]
  /** R$ em risco de cada período, na mesma ordem de `periods`. */
  losses: number[]
  current: number
  playing: boolean
  onSelect: (index: number) => void
  onPlay: () => void
}

/** Seletor de mês: histograma clicável do R$ em risco, com setas, play e arrastar na faixa. */
export function MonthStrip({ periods, losses, current, playing, onSelect, onPlay }: Props) {
  const n = periods.length
  const [start, setStart] = useState(Math.max(0, n - WINDOW))
  const [folded, setFolded] = useState(false)
  const stripRef = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)

  // Janela deslizante dos 12 meses mais recentes; anda junto quando a seleção sai da borda.
  const maxStart = Math.max(0, n - WINDOW)
  let first = Math.min(Math.max(start, 0), maxStart)
  if (current < first) first = current
  else if (current >= first + WINDOW) first = current - WINDOW + 1
  useEffect(() => setStart(first), [first])

  const visible = periods.slice(first, first + WINDOW)
  const max = Math.max(1, ...losses.slice(first, first + WINDOW))
  const go = (i: number) => onSelect(Math.min(n - 1, Math.max(0, i)))

  const pick = (e: PointerEvent) => {
    const el = stripRef.current
    if (!el || !visible.length) return
    const r = el.getBoundingClientRect()
    const ratio = (e.clientX - r.left) / r.width
    go(first + Math.min(visible.length - 1, Math.max(0, Math.floor(ratio * visible.length))))
  }

  const onKey = (e: KeyboardEvent) => {
    const map: Record<string, number> = { ArrowLeft: current - 1, ArrowDown: current - 1, ArrowRight: current + 1, ArrowUp: current + 1, Home: 0, End: n - 1 }
    if (!(e.key in map)) return
    e.preventDefault()
    go(map[e.key])
  }

  return (
    <Root data-folded={folded} style={{ ['--n' as string]: visible.length }}>
      <div className="nav">
        <button type="button" aria-label="Mês anterior" disabled={current <= 0} onClick={() => go(current - 1)}><Icon name="prev" size={16} className="" /></button>
        <span className="month" aria-live="polite">{periods[current] ? monthShort(periods[current]) : '—'}</span>
        <button type="button" aria-label="Próximo mês" disabled={current >= n - 1} onClick={() => go(current + 1)}><Icon name="next" size={16} className="" /></button>
      </div>
      <button type="button" className="fold" aria-label={folded ? 'Mostrar histograma' : 'Recolher histograma'} aria-expanded={!folded} onClick={() => setFolded((v) => !v)}>
        <Icon name="caretDown" size={16} className="" />
      </button>
      <button type="button" className="play" aria-label={playing ? 'Pausar' : 'Reproduzir a partir do mês selecionado'} onClick={onPlay}>
        <Icon name={playing ? 'pause' : 'play'} size={16} weight="fill" className="" />
      </button>
      <div
        ref={stripRef}
        className="strip"
        role="slider"
        tabIndex={0}
        aria-label="Mês"
        aria-valuemin={0}
        aria-valuemax={n - 1}
        aria-valuenow={current}
        aria-valuetext={periods[current] ? `${monthShort(periods[current])}, ${moneyShort(losses[current] ?? 0)} em risco` : undefined}
        onKeyDown={onKey}
        onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); pick(e) }}
        onPointerMove={(e) => dragging.current && pick(e)}
        onPointerUp={() => { dragging.current = false }}
        onPointerCancel={() => { dragging.current = false }}
      >
        {visible.map((p, k) => {
          const i = first + k
          const month = Number(p.slice(5, 7))
          const year = month === 1 || k === 0
          return (
            <div key={p} className="col" data-sel={i === current} title={`${monthShort(p)} · ${moneyShort(losses[i] ?? 0)} em risco`}>
              <div className="bar" style={{ height: `${Math.max(4, ((losses[i] ?? 0) / max) * 32)}px` }} />
              <span className="tick"><span className="letter">{INITIALS[month - 1]}</span>{year && <span className="yr">{` ’${p.slice(2, 4)}`}</span>}</span>
            </div>
          )
        })}
      </div>
    </Root>
  )
}
