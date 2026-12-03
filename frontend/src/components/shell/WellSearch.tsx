import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { getWellOptions } from '../../api/ruma'
import { useApiData } from '../../api/useApiData'
import { normalize } from '../../domain/help'
import { gsap, prefersReducedMotion } from '../../motion'
import { useRuma } from '../../state/useRuma'
import { MOBILE, t } from '../../theme/tokens'
import { Icon } from '../Icon'

const Root = styled.div`
  position: relative;
  .box {
    display: flex;
    align-items: center;
    width: 48px;
    height: 48px;
    border-radius: ${t.radius.pill};
    background: ${t.c.surface};
    box-shadow: ${t.shadow.card};
    overflow: hidden;
  }
  .box button { display: grid; place-items: center; width: 48px; height: 48px; flex: none; color: ${t.c.text}; }
  input { flex: 1; min-width: 0; height: 100%; padding: 0 16px 0 0; border: 0; background: none; font-size: 14px; outline: none; }
  input::placeholder { color: ${t.c.muted}; }
  input::-webkit-search-cancel-button { display: none; }
  ul {
    position: absolute;
    top: calc(100% + 10px);
    right: 0;
    z-index: 70;
    width: 320px;
    margin: 0;
    padding: 6px;
    list-style: none;
    border-radius: 20px;
    background: ${t.c.surface};
    box-shadow: ${t.shadow.raised}, inset 0 0 0 1px ${t.c.lineSoft};
  }
  li { display: flex; align-items: center; gap: 12px; padding: 9px 10px; border-radius: 14px; cursor: pointer; }
  li[data-active='true'] { background: ${t.c.sunken}; }
  li .rank { display: grid; place-items: center; min-width: 34px; height: 34px; padding: 0 6px; border-radius: ${t.radius.pill}; background: ${t.c.sunken}; font-size: 11.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
  li[data-active='true'] .rank { background: ${t.c.ink}; color: ${t.c.onInk}; }
  li b { display: block; font-size: 13.5px; font-weight: 600; }
  li small { display: block; font-size: 12px; color: ${t.c.muted}; }
  .none { padding: 12px; font-size: 13px; color: ${t.c.muted}; }
  ${MOBILE} { ul { width: calc(100vw - 32px); right: -60px; } }
`
const OPEN_W = 300

/** Busca rápida de poço: a lupa abre num campo em pill; Enter leva o poço para a fila. */
export function WellSearch() {
  const { settings, version, select, hasData } = useRuma()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const options = useApiData(open && hasData && settings.operator ? (signal) => getWellOptions(settings, signal) : null, [open, settings.operator, settings.field, version])

  const results = useMemo(() => {
    const q = normalize(query.trim())
    if (!q) return []
    return (options.data?.data ?? []).filter((w) => normalize(w.wellId).includes(q) || normalize(w.field).includes(q)).slice(0, 8)
  }, [options.data, query])

  useEffect(() => {
    const el = box.current
    if (!el) return
    const w = innerWidth < 720 ? Math.min(OPEN_W, innerWidth - 150) : OPEN_W
    if (prefersReducedMotion()) gsap.set(el, { width: open ? w : 48 })
    else gsap.to(el, { width: open ? w : 48, duration: 0.5, ease: open ? 'power3.out' : 'power2.inOut' })
    if (open) input.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => !root.current?.contains(e.target as Node) && close()
    document.addEventListener('pointerdown', down)
    return () => document.removeEventListener('pointerdown', down)
  })

  const close = () => {
    setOpen(false)
    setQuery('')
  }
  const pick = (wellId: string | undefined) => {
    if (!wellId) return
    select(wellId)
    navigate('/fila')
    close()
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
    else if (e.key === 'Enter') { e.preventDefault(); pick(results[active]?.wellId) }
    else if (e.key === 'Escape') close()
  }

  return (
    <Root ref={root}>
      <div className="box" ref={box}>
        <button type="button" aria-label={open ? 'Fechar busca' : 'Buscar poço'} onClick={() => (open ? close() : setOpen(true))}>
          <Icon name={open ? 'close' : 'search'} size={18} />
        </button>
        <input
          ref={input}
          type="search"
          tabIndex={open ? 0 : -1}
          aria-label="Buscar poço ou campo"
          placeholder="Buscar poço ou campo…"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActive(0) }}
          onKeyDown={onKey}
        />
      </div>
      {open && query.trim() && (
        <ul role="listbox" aria-label="Poços encontrados">
          {results.map((w, i) => (
            <li key={w.wellId} role="option" aria-selected={i === active} data-active={i === active} onMouseEnter={() => setActive(i)} onClick={() => pick(w.wellId)}>
              <span className="rank">{w.rank}º</span>
              <span><b>{w.wellId}</b><small>{w.field}</small></span>
            </li>
          ))}
          {!results.length && <li className="none" aria-disabled>{options.loading ? 'Buscando…' : 'Nenhum poço com esse nome.'}</li>}
        </ul>
      )}
    </Root>
  )
}
