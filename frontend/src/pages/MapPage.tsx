import { ColumnLayer } from '@deck.gl/layers'
import { MapboxOverlay } from '@deck.gl/mapbox'
import maplibregl, { type StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { getMap, uploadLocations } from '../api/ruma'
import type { MapWell } from '../api/types'
import { useApiData } from '../api/useApiData'
import { gsap, prefersReducedMotion, useGSAP } from '../motion'
import { EmptyState, LoadingState, NoDataState, PageTemplate, RefreshButton } from '../components/screen'
import { Button, Card, ListRow, ListRows, Rank, StatusTag } from '../components/ui'
import { Legend } from '../components/viz'
import { useToast } from '../components/toast'
import { fmt, monthLabel, moneyShort, monthShort } from '../domain/format'
import { useRuma } from '../state/useRuma'
import { ACCENTS, palettes, type ThemeName } from '../theme/palette'
import { MOBILE, numeric, t } from '../theme/tokens'
import { useAppearance } from '../theme/useTheme'

type RGBA = [number, number, number, number]

const ANP_WELLS_URL = 'https://cdp.anp.gov.br/ords/r/cdp_apex/consulta-dados-publicos-cdp/consulta-de-po%C3%A7os'
const STYLES = {
  light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
}
const BLANK = (dark: boolean): StyleSpecification => ({
  version: 8,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': dark ? '#1B1E23' : '#EDEFF2' } }],
})

const rgb = (hex: string, a: number): RGBA => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), a]

/** Cores das colunas: só o acento, o grafite e cinzas, como o resto da interface. */
function columnColors(theme: ThemeName, accent: string): Record<string, RGBA> {
  const p = palettes[theme]
  return {
    Investigar: rgb(accent, 240),
    Observar: rgb(p.ink, 215),
    'Pode esperar': rgb(p.subtle, 150),
    'Sem referência': rgb(p.line, 140),
  }
}

/** Mapa em tela cheia, atrás de tudo; os cards flutuam por cima, como num app de mapas. */
const Full = styled.div`
  position: fixed;
  inset: 0;
  z-index: 0;
  background: ${t.c.sunken};
  .gl { position: absolute; inset: 0; }
  .maplibregl-ctrl-attrib { font-size: 10px; border-radius: ${t.radius.pill}; }
  /* Acima do botão flutuante de ajuda. */
  .maplibregl-ctrl-bottom-right { margin: 0 20px 90px 0; }
  .maplibregl-ctrl-group { border-radius: ${t.radius.inner}; box-shadow: ${t.shadow.raised}; overflow: hidden; }
  .float > section { box-shadow: ${t.shadow.float}; }
  .left, .right { position: absolute; top: calc(var(--bar-h, 96px) + 6px); z-index: 2; display: flex; flex-direction: column; gap: 12px; }
  .left { left: 24px; width: 360px; }
  .right { right: 24px; width: 360px; max-height: calc(100dvh - var(--bar-h, 96px) - 150px); }
  .right > section { min-height: 0; }
  .right section > div { min-height: 0; }
  .bottom { position: absolute; left: 50%; bottom: 22px; translate: -50% 0; width: min(760px, calc(100vw - 48px)); z-index: 3; }
  .kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0; margin-top: 4px; }
  .kpis div { padding: 0 12px; border-left: 1px solid ${t.c.lineSoft}; }
  .kpis div:first-child { padding-left: 0; border-left: 0; }
  .kpis small { display: block; font-size: 11.5px; color: ${t.c.muted}; white-space: nowrap; }
  .kpis b { display: block; margin-top: 4px; font-size: 19px; font-weight: 600; letter-spacing: -0.035em; color: ${t.c.text}; ${numeric} }
  .kpis div:first-child b { color: ${t.c.accentText}; }
  .actions { display: flex; gap: 8px; margin-top: 16px; }
  @media (max-width: 1080px) { .right { display: none; } }
  ${MOBILE} {
    .left { left: 12px; right: 12px; width: auto; }
    .left .sub { display: none; }
    .bottom { bottom: 12px; width: calc(100vw - 24px); }
    .maplibregl-ctrl-bottom-right { display: none; }
  }
`
/** Controle do tempo em pill, flutuando sobre o mapa. */
const Overlay = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 18px;
  padding: 8px 20px 8px 8px;
  border-radius: ${t.radius.pill};
  background: color-mix(in srgb, ${t.c.surface} 94%, transparent);
  box-shadow: ${t.shadow.float};
  backdrop-filter: blur(12px);
  .time { flex: 1 1 260px; display: flex; align-items: center; gap: 14px; min-width: 0; }
  .time input { flex: 1; accent-color: ${t.c.ink}; min-width: 0; padding: 0; border: 0; background: none; }
  .time .month { min-width: 64px; padding: 6px 12px; border-radius: ${t.radius.pill}; background: ${t.c.ink}; color: ${t.c.onInk}; font-weight: 600; font-size: 12.5px; text-align: center; ${numeric} }
  ${MOBILE} { border-radius: ${t.radius.card}; padding: 8px; .legend { display: none; } }
`
/** Telas sem mapa (sem dados, sem coordenadas, carregando) ficam no fluxo normal, abaixo do topo. */
const Plain = styled.div`
  padding: calc(var(--bar-h, 96px) + 26px) 32px 64px;
  max-width: 1680px;
  margin: 0 auto;
  ${MOBILE} { padding: calc(var(--bar-h, 80px) + 14px) 16px 48px; }
`
/** Poço escolhido no mapa: rótulo → valor, como no painel da Fila. */
const Picked = styled.dl`
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 0 12px;
  margin: 0 0 18px;
  font-size: 13.5px;
  dt, dd { padding: 11px 0; border-top: 1px solid ${t.c.lineSoft}; }
  dt:first-of-type, dd:first-of-type { border-top: 0; padding-top: 0; }
  dt { color: ${t.c.muted}; }
  dd { margin: 0; text-align: right; font-weight: 600; color: ${t.c.text}; ${numeric} }
`
const Hint = styled.p`
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: ${t.c.muted};
`

/** Espaço livre do mapa: desconta o topo e os cards flutuantes. */
function mapPadding() {
  const bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar-h')) || 96
  const wide = innerWidth > 1080
  const small = innerWidth <= 720
  return { top: bar + (small ? 190 : 30), bottom: small ? 100 : 110, left: small ? 20 : 410, right: wide ? 410 : 40 }
}

export default function MapPage() {
  const { hasData, status, error, settings, select, reload, loadedAt, version } = useRuma()
  const navigate = useNavigate()
  const toast = useToast()
  const { theme, accent } = useAppearance()
  const dark = theme === 'dark'
  const colors = useMemo(() => columnColors(theme, ACCENTS.find((a) => a.id === accent)?.value ?? ACCENTS[0].value), [theme, accent])
  const [uploads, setUploads] = useState(0)
  const res = useApiData(hasData && settings.operator ? (signal) => getMap(settings, signal) : null, [hasData, settings.operator, settings.field, version, uploads])
  const data = res.data
  const periods = data?.meta.periods ?? []
  const [index, setIndex] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [picked, setPicked] = useState<MapWell | null>(null)
  const [zoom, setZoom] = useState(8)
  const current = index === null ? periods.length - 1 : Math.min(index, periods.length - 1)
  const period = periods[current] ?? null

  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const overlayRef = useRef<MapboxOverlay | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const stage = useRef<HTMLDivElement>(null)

  const wells = useMemo(() => data?.data ?? [], [data])
  const maxLoss = useMemo(() => Math.max(1, ...wells.flatMap((w) => w.history.map((h) => h.loss))), [wells])
  const byPeriod = useMemo(() => new Map(wells.map((w) => [w.wellId, new Map(w.history.map((h) => [h.period, h]))])), [wells])

  useEffect(() => {
    if (!container.current || !wells.length) return
    const map = new maplibregl.Map({
      container: container.current,
      style: STYLES[dark ? 'dark' : 'light'],
      center: [data!.meta.center!.longitude, data!.meta.center!.latitude],
      zoom: 8,
      pitch: 55,
      bearing: -18,
      attributionControl: { compact: true },
    })
    let loaded = false
    map.on('load', () => (loaded = true))
    map.on('error', () => {
      if (!loaded) {
        loaded = true
        map.setStyle(BLANK(dark))
      }
    })
    map.on('zoomend', () => setZoom(map.getZoom()))
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right')
    const overlay = new MapboxOverlay({ interleaved: false, layers: [] })
    map.addControl(overlay)
    const cells = new Map<string, number>()
    for (const w of wells) {
      const k = `${Math.round(w.latitude * 2)}:${Math.round(w.longitude * 2)}`
      cells.set(k, (cells.get(k) ?? 0) + w.loss + 1)
    }
    const [best] = [...cells.entries()].sort((x, y) => y[1] - x[1])[0] ?? ['0:0']
    const [cLat, cLon] = best.split(':').map((v) => Number(v) / 2)
    const near = wells.filter((w) => Math.abs(w.latitude - cLat!) < 0.6 && Math.abs(w.longitude - cLon!) < 0.6)
    const focus = near.length ? near : wells
    const lats = focus.map((w) => w.latitude)
    const lons = focus.map((w) => w.longitude)
    map.fitBounds(
      [
        [Math.min(...lons), Math.min(...lats)],
        [Math.max(...lons), Math.max(...lats)],
      ],
      { padding: mapPadding(), pitch: 55, bearing: -18, duration: 0, maxZoom: 12 },
    )
    setZoom(map.getZoom())
    mapRef.current = map
    overlayRef.current = overlay
    return () => {
      overlayRef.current = null
      mapRef.current = null
      map.remove()
    }
  }, [wells, dark, data])

  useEffect(() => {
    const overlay = overlayRef.current
    if (!overlay) return
    const grow = Math.min(40, Math.max(1, 2 ** (12.5 - zoom)))
    const layer = new ColumnLayer<MapWell>({
      id: 'wells',
      data: wells,
      diskResolution: 10,
      radius: 75 * grow,
      extruded: true,
      pickable: true,
      elevationScale: Math.sqrt(grow) * 1.6,
      getPosition: (w) => [w.longitude, w.latitude],
      getElevation: (w) => {
        const h = period ? byPeriod.get(w.wellId)?.get(period) : undefined
        return h ? 80 + Math.sqrt(h.loss / maxLoss) * 7000 : 0
      },
      getFillColor: (w) => {
        const h = period ? byPeriod.get(w.wellId)?.get(period) : undefined
        if (!h) return [0, 0, 0, 0]
        const c = colors[h.alert] ?? colors['Pode esperar']!
        return w.placement === 'exact' ? c : ([c[0], c[1], c[2], Math.round(c[3] * 0.6)] as RGBA)
      },
      updateTriggers: { getElevation: [period, maxLoss], getFillColor: [period, colors] },
      transitions: { getElevation: { duration: 700 }, getFillColor: { duration: 500 } },
      onClick: (info) => info.object && setPicked(info.object),
    })
    overlay.setProps({
      layers: [layer],
      getTooltip: ({ object }: { object?: MapWell | null }) => {
        if (!object) return null
        const h = period ? byPeriod.get(object.wellId)?.get(period) : undefined
        const line = h ? `${h.alert} · ${moneyShort(h.loss)} em risco` : 'Sem produção no mês'
        return {
          html: `<b>${object.wellId}</b><br/>${object.field}<br/>${line}`,
          style: { background: 'var(--ink)', color: 'var(--on-ink)', borderRadius: '14px', fontSize: '12px', lineHeight: '1.5', padding: '9px 13px', boxShadow: '0 12px 28px -8px rgba(0,0,0,.35)' },
        }
      },
    })
  }, [wells, period, byPeriod, maxLoss, colors, zoom])

  useEffect(() => {
    if (!playing || periods.length < 2) return
    const id = window.setInterval(() => {
      setIndex((i) => {
        const next = (i === null ? periods.length - 1 : i) + 1
        if (next >= periods.length) {
          setPlaying(false)
          return periods.length - 1
        }
        return next
      })
    }, 1100)
    return () => window.clearInterval(id)
  }, [playing, periods.length])

  const play = () => {
    if (playing) return setPlaying(false)
    if (current >= periods.length - 1) setIndex(0)
    setPlaying(true)
  }

  const monthTotals = useMemo(() => {
    if (!period) return null
    let loss = 0
    let investigate = 0
    for (const w of wells) {
      const h = byPeriod.get(w.wellId)?.get(period)
      if (!h) continue
      loss += h.loss
      if (h.alert === 'Investigar') investigate++
    }
    return { loss, investigate }
  }, [wells, byPeriod, period])

  // Maiores R$ em risco do mês mostrado no mapa.
  const top = useMemo(() => {
    if (!period) return []
    return wells
      .map((w) => ({ w, h: byPeriod.get(w.wellId)?.get(period) }))
      .filter((x) => x.h && x.h.loss > 0)
      .sort((a, b) => b.h!.loss - a.h!.loss)
      .slice(0, 10)
  }, [wells, byPeriod, period])

  /** Escolhe um poço e leva o mapa até ele. */
  const focusWell = (w: MapWell) => {
    setPicked(w)
    mapRef.current?.flyTo({ center: [w.longitude, w.latitude], zoom: Math.max(zoom, 11), duration: 900 })
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const r = await uploadLocations(file)
      toast.success('Coordenadas carregadas', r.status === 'imported' ? `${fmt(r.locations)} poços com latitude e longitude.` : 'Esse arquivo já estava no servidor.')
      setUploads((n) => n + 1)
    } catch (err) {
      toast.error('Não foi possível ler o arquivo', err instanceof Error ? err.message : String(err))
    }
  }

  const meta = data?.meta
  const noLocations = meta && !wells.length

  const immersive = hasData && status === 'ready' && !!meta && !noLocations
  useGSAP(
    () => {
      if (!immersive || prefersReducedMotion() || !stage.current) return
      const q = gsap.utils.selector(stage)
      gsap.fromTo(q('.left > *'), { autoAlpha: 0, x: -24 }, { autoAlpha: 1, x: 0, duration: 0.7, stagger: 0.08, ease: 'power3.out', delay: 0.15, clearProps: 'transform' })
      gsap.fromTo(q('.right'), { autoAlpha: 0, x: 24 }, { autoAlpha: 1, x: 0, duration: 0.7, ease: 'power3.out', delay: 0.25, clearProps: 'transform' })
      gsap.fromTo(q('.bottom'), { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power3.out', delay: 0.35, clearProps: 'transform' })
    },
    { dependencies: [immersive], scope: stage },
  )
  useGSAP(
    () => {
      const el = stage.current?.querySelector('.picked')
      if (el && !prefersReducedMotion()) gsap.fromTo(el, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.4, ease: 'power3.out' })
    },
    { dependencies: [picked?.wellId], scope: stage },
  )

  const plain = (body: ReactNode) => (
    <Plain>
      <PageTemplate
        title="Mapa do risco"
        subtitle="Cada coluna é um poço: a altura é o R$ em risco do mês e a cor é a situação."
        onRefresh={reload}
        updatedAt={loadedAt}
        status={status}
        error={error}
        empty={!hasData && <NoDataState />}
      >
        {body}
      </PageTemplate>
    </Plain>
  )
  const fileInput = <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }} />

  if (!hasData || status !== 'ready' || !meta || noLocations)
    return plain(
      <>
        {fileInput}
        {noLocations ? (
          <EmptyState
            icon="map"
            title="Faltam as coordenadas dos poços"
            description="A produção da ANP não traz latitude e longitude. Exporte a Tabela de Poços Perfurados no painel da ANP e envie o CSV aqui (ou coloque o arquivo em dadosPublicosPocos/)."
            actions={
              <>
                <Button variant="solid" icon="upload" onClick={() => fileRef.current?.click()}>Enviar tabela de poços</Button>
                <Button icon="external" onClick={() => window.open(ANP_WELLS_URL, '_blank', 'noopener')}>Abrir painel da ANP</Button>
              </>
            }
          />
        ) : (
          <LoadingState label={res.error ?? 'Montando o mapa…'} />
        )}
      </>,
    )

  return (
    <Full ref={stage}>
      {fileInput}
      <div ref={container} className="gl" />

      <div className="left">
        <div className="float">
          <Card
            eyebrow={`${settings.operator} · ${period ? monthLabel(period) : ''}`}
            title="Mapa do risco"
            info="Cada coluna é um poço. A altura é o R$ em risco do mês e a cor é a situação: destaque para Investigar, grafite para Observar, cinza para Pode esperar. Dê play para ver o risco se mover nos últimos meses. Arraste com o botão direito para girar o mapa."
          >
            <p className="sub" style={{ margin: '-8px 0 14px', fontSize: 13, color: 'var(--muted)' }}>A altura é o R$ em risco; a cor, a situação.</p>
            <div className="kpis">
              <div><small>R$ em risco</small><b>{moneyShort(monthTotals?.loss ?? 0)}</b></div>
              <div><small>Em Investigar</small><b>{fmt(monthTotals?.investigate ?? 0)}</b></div>
              <div title={`${fmt(meta.exact)} na posição exata e ${fmt(meta.approximate)} no centro do campo.${meta.missing > 0 ? ` ${fmt(meta.missing)} sem coordenada.` : ''}`}><small>No mapa</small><b>{fmt(wells.length)}</b></div>
            </div>
            <div className="actions">
              <Button size="sm" icon="upload" onClick={() => fileRef.current?.click()}>Enviar tabela de poços</Button>
              <RefreshButton onRefresh={reload} label="Atualizar" />
            </div>
          </Card>
        </div>
        {picked && (
          <div className="float picked">
            <Card
              eyebrow="Poço selecionado"
              title={picked.wellId}
              subtitle={picked.field}
              actions={<Button variant="soft" size="sm" icon="close" aria-label="Limpar seleção" onClick={() => setPicked(null)} />}
            >
              <Picked>
                <dt>R$ em risco</dt><dd>{moneyShort(picked.loss)}</dd>
                <dt>Situação</dt><dd><StatusTag status={picked.status} /></dd>
                <dt>Posição na fila</dt><dd>{picked.rank}º</dd>
                <dt>Localização</dt><dd>{picked.placement === 'exact' ? 'exata' : 'centro do campo'}</dd>
              </Picked>
              <Button variant="solid" block trailing="arrowUpRight" onClick={() => { select(picked.wellId); navigate('/fila') }}>Abrir na fila</Button>
            </Card>
          </div>
        )}
      </div>

      <div className="right float">
        <Card
          maxBodyHeight={9999}
          title={period ? `Maiores riscos em ${monthShort(period)}` : 'Maiores riscos'}
          info="Os 10 poços com mais R$ em risco no mês mostrado no mapa. Clique para ir até o poço."
        >
          {top.length ? (
            <ListRows>
              {top.map(({ w, h }, i) => {
                const on = picked?.wellId === w.wellId
                return (
                  <ListRow
                    key={w.wellId}
                    leading={<Rank style={on ? { background: 'var(--ink)', color: 'var(--on-ink)' } : undefined}>{i + 1}</Rank>}
                    title={w.wellId}
                    subtitle={w.field}
                    value={moneyShort(h!.loss)}
                    active={on}
                    onClick={() => focusWell(w)}
                  />
                )
              })}
            </ListRows>
          ) : (
            <Hint>Nenhum poço com R$ em risco neste mês.</Hint>
          )}
        </Card>
      </div>

      <div className="bottom">
        <Overlay>
          <div className="time">
            <Button variant="solid" icon={playing ? 'pause' : 'play'} aria-label={playing ? 'Pausar' : 'Reproduzir os meses'} onClick={play} />
            <input type="range" min={0} max={Math.max(0, periods.length - 1)} value={current} aria-label="Mês" onChange={(e) => { setPlaying(false); setIndex(Number(e.target.value)) }} />
            <span className="month">{period ? monthShort(period) : '—'}</span>
          </div>
          <div className="legend">
            <Legend items={[{ kind: 'accentDot', label: 'Investigar' }, { kind: 'dot', label: 'Observar' }, { kind: 'faded', label: 'Pode esperar' }]} />
          </div>
        </Overlay>
      </div>
    </Full>
  )
}
