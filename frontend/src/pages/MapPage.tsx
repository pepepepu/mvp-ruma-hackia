import { ColumnLayer } from '@deck.gl/layers'
import { MapboxOverlay } from '@deck.gl/mapbox'
import maplibregl, { type StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { getMap, uploadLocations } from '../api/ruma'
import type { MapWell } from '../api/types'
import { useApiData } from '../api/useApiData'
import { Card, StatCard, StatGrid } from '../components/cards'
import { Icon } from '../components/Icon'
import { ActionButton, EmptyState, MainScreenTemplate, NoDataState } from '../components/screen'
import { useToast } from '../components/toast'
import { fmt, moneyShort, monthLabel, monthShort, share } from '../domain/format'
import { useRuma } from '../state/useRuma'
import { MOBILE, theme as t } from '../theme/tokens'

type Mode = 'risk' | 'radar'
type RGBA = [number, number, number, number]

const ANP_WELLS_URL = 'https://cdp.anp.gov.br/ords/r/cdp_apex/consulta-dados-publicos-cdp/consulta-de-po%C3%A7os'
const STYLES = {
  light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
}
const BLANK = (dark: boolean): StyleSpecification => ({
  version: 8,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': dark ? '#0e1415' : '#eef1ec' } }],
})

const COLORS: Record<string, RGBA> = {
  Investigar: [214, 128, 28, 235],
  Observar: [23, 121, 111, 225],
  'Pode esperar': [150, 172, 162, 170],
  'Sem referência': [190, 196, 192, 150],
}
const RADAR_LOW: RGBA = [83, 170, 156, 200]
const RADAR_HIGH: RGBA = [226, 106, 36, 245]

const mix = (a: RGBA, b: RGBA, k: number): RGBA => a.map((v, i) => Math.round(v + (b[i]! - v) * k)) as RGBA

const Stage = styled.div`
  position: relative;
  height: min(68vh, 640px);
  min-height: 420px;
  border-radius: 12px;
  overflow: hidden;
  background: ${t.color.tint};
  .maplibregl-ctrl-attrib { font-size: 10px; }
  ${MOBILE} { height: 62vh; min-height: 360px; }
`
const Overlay = styled.div`
  position: absolute;
  left: 14px;
  right: 14px;
  bottom: 14px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  padding: 12px 14px;
  border-radius: 14px;
  background: color-mix(in srgb, ${t.color.surface} 92%, transparent);
  border: 1px solid ${t.color.border};
  box-shadow: ${t.shadow.raised};
  backdrop-filter: blur(6px);
  z-index: 2;
  .modes { display: inline-flex; padding: 3px; border-radius: 10px; background: ${t.color.tint}; }
  .modes button { border: 0; background: transparent; padding: 7px 12px; font-size: 12.5px; color: ${t.color.muted}; border-radius: 8px; display: inline-flex; gap: 6px; align-items: center; }
  .modes button[aria-pressed='true'] { background: ${t.color.surface}; color: ${t.color.primaryText}; box-shadow: ${t.shadow.card}; }
  .time { flex: 1 1 260px; display: flex; align-items: center; gap: 10px; min-width: 0; }
  .time input { flex: 1; accent-color: ${t.color.primary}; min-width: 0; padding: 0; border: 0; background: none; }
  .time .month { min-width: 64px; font-weight: 700; font-size: 13px; color: ${t.color.text}; text-align: right; }
  .play { width: 38px; height: 38px; padding: 0; display: grid; place-items: center; border-radius: 10px; }
  .legend { display: flex; flex-wrap: wrap; gap: 6px 12px; font-size: 11.5px; color: ${t.color.muted}; }
  .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; vertical-align: -1px; }
  .ramp { display: inline-block; width: 70px; height: 8px; border-radius: 4px; margin: 0 6px; vertical-align: 0; background: linear-gradient(90deg, rgb(83 170 156), rgb(226 106 36)); }
  ${MOBILE} { left: 8px; right: 8px; bottom: 8px; padding: 10px; .legend { display: none; } }
`
const Picked = styled.div`
  position: absolute;
  top: 14px;
  left: 14px;
  width: min(300px, calc(100% - 28px));
  padding: 14px 16px;
  border-radius: 14px;
  background: ${t.color.surface};
  border: 1px solid ${t.color.border};
  box-shadow: ${t.shadow.raised};
  z-index: 2;
  font-size: 12.5px;
  color: ${t.color.muted};
  .head { display: flex; align-items: start; justify-content: space-between; gap: 8px; }
  .head strong { display: block; font-size: 15px; color: ${t.color.text}; }
  .head button { border: 0; background: none; padding: 2px; color: ${t.color.subtle}; }
  dl { display: grid; grid-template-columns: 1fr auto; gap: 5px 10px; margin: 10px 0 12px; }
  dd { margin: 0; text-align: right; font-weight: 600; color: ${t.color.text}; }
  .actions { display: flex; }
  .actions > button { flex: 1; }
`
const Note = styled.p`
  margin: 10px 2px 0;
  font-size: 12.5px;
  color: ${t.color.muted};
  a { color: ${t.color.primaryText}; }
`

function useDarkTheme() {
  const read = () => document.documentElement.getAttribute('data-theme') === 'dark'
  const [dark, setDark] = useState(read)
  useEffect(() => {
    const obs = new MutationObserver(() => setDark(read()))
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => obs.disconnect()
  }, [])
  return dark
}

export default function MapPage() {
  const { hasData, status, error, settings, select, reload, loadedAt, version } = useRuma()
  const navigate = useNavigate()
  const toast = useToast()
  const dark = useDarkTheme()
  const [uploads, setUploads] = useState(0)
  const res = useApiData(hasData && settings.operator ? (signal) => getMap(settings, signal) : null, [hasData, settings.operator, settings.field, version, uploads])
  const data = res.data
  const periods = data?.meta.periods ?? []
  const [mode, setMode] = useState<Mode>('risk')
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
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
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
      { padding: { top: 60, bottom: 130, left: 40, right: 60 }, pitch: 55, bearing: -18, duration: 0, maxZoom: 12 },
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
        if (mode === 'radar') return w.probability === null ? 0 : 150 + w.probability * 9000
        const h = period ? byPeriod.get(w.wellId)?.get(period) : undefined
        return h ? 80 + Math.sqrt(h.loss / maxLoss) * 7000 : 0
      },
      getFillColor: (w) => {
        if (mode === 'radar') {
          if (w.probability === null) return [0, 0, 0, 0]
          return mix(RADAR_LOW, RADAR_HIGH, Math.min(1, w.probability / 0.3))
        }
        const h = period ? byPeriod.get(w.wellId)?.get(period) : undefined
        if (!h) return [0, 0, 0, 0]
        const c = COLORS[h.alert] ?? COLORS['Pode esperar']!
        return w.placement === 'exact' ? c : ([c[0], c[1], c[2], Math.round(c[3] * 0.6)] as RGBA)
      },
      updateTriggers: { getElevation: [mode, period, maxLoss], getFillColor: [mode, period] },
      transitions: { getElevation: { duration: 700 }, getFillColor: { duration: 500 } },
      onClick: (info) => setPicked(info.object ?? null),
    })
    overlay.setProps({
      layers: [layer],
      getTooltip: ({ object }: { object?: MapWell | null }) => {
        if (!object) return null
        const h = period ? byPeriod.get(object.wellId)?.get(period) : undefined
        const line = mode === 'radar'
          ? object.probability === null ? 'Fora do radar (já em Investigar)' : `Chance em ${data?.meta.targetPeriod ? monthShort(data.meta.targetPeriod) : 'próximo mês'}: ${share(object.probability)}`
          : h ? `${h.alert} · ${moneyShort(h.loss)} em risco` : 'Sem produção no mês'
        return {
          html: `<b>${object.wellId}</b><br/>${object.field}<br/>${line}`,
          style: { background: 'var(--c-surface)', color: 'var(--c-text)', border: '1px solid var(--c-border)', borderRadius: '10px', fontSize: '12px', padding: '8px 10px', boxShadow: '0 8px 24px rgba(0,0,0,.12)' },
        }
      },
    })
  }, [wells, mode, period, byPeriod, maxLoss, data, dark, zoom])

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
    setMode('risk')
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
  const radarCount = wells.filter((w) => w.probability !== null).length

  return (
    <MainScreenTemplate
      icon="map"
      eyebrow="Inteligência"
      title="Mapa do risco"
      subtitle="Cada coluna é um poço. A altura é o R$ em risco do mês e a cor é a situação. Dê play para ver o risco se mover nos últimos meses, ou troque para o radar e veja onde ele deve aparecer no mês que vem."
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status}
      error={error}
      empty={!hasData && <NoDataState />}
      actions={
        <>
          <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }} />
          <ActionButton icon="upload" onClick={() => fileRef.current?.click()}>Enviar tabela de poços</ActionButton>
        </>
      }
    >
      {noLocations ? (
        <EmptyState
          icon="map"
          title="Faltam as coordenadas dos poços"
          description="A produção da ANP não traz latitude e longitude. Exporte a Tabela de Poços Perfurados no painel da ANP e envie o CSV aqui (ou coloque o arquivo em dadosPublicosPocos/)."
          actions={
            <>
              <ActionButton variant="primary" icon="upload" onClick={() => fileRef.current?.click()}>Enviar tabela de poços</ActionButton>
              <ActionButton icon="external" onClick={() => window.open(ANP_WELLS_URL, '_blank', 'noopener')}>Abrir painel da ANP</ActionButton>
            </>
          }
        />
      ) : (
        <>
          {meta && (
            <StatGrid data-reveal>
              <StatCard label="Poços no mapa" value={fmt(wells.length)} hint={`${fmt(meta.exact)} na posição exata · ${fmt(meta.approximate)} no centro do campo`} icon="pin" />
              <StatCard label={period ? `Em Investigar em ${monthShort(period)}` : 'Em Investigar'} value={fmt(monthTotals?.investigate ?? 0)} hint="colunas laranja" icon="alert" tone="amber" />
              <StatCard label={period ? `R$ em risco em ${monthShort(period)}` : 'R$ em risco'} value={moneyShort(monthTotals?.loss ?? 0)} hint="soma das colunas do mês" icon="trend" />
              <StatCard label="No radar" value={fmt(radarCount)} hint={meta.targetPeriod ? `chance de alerta em ${monthLabel(meta.targetPeriod)}` : ''} icon="radar" />
            </StatGrid>
          )}
          <Card padding="sm" data-reveal>
            <Stage>
              <div ref={container} style={{ position: 'absolute', inset: 0 }} />
              {picked && (
                <Picked>
                  <div className="head">
                    <div>
                      <strong>{picked.wellId}</strong>
                      {picked.field}
                    </div>
                    <button type="button" aria-label="Fechar" onClick={() => setPicked(null)}><Icon name="close" size={16} className="" /></button>
                  </div>
                  <dl>
                    <dt>Posição na fila</dt><dd>{picked.rank}º</dd>
                    <dt>Situação</dt><dd>{picked.status}</dd>
                    <dt>R$ em risco</dt><dd>{moneyShort(picked.loss)}</dd>
                    <dt>Chance no próximo mês</dt><dd>{picked.probability === null ? '—' : share(picked.probability)}</dd>
                    <dt>Localização</dt><dd>{picked.placement === 'exact' ? 'exata' : 'centro do campo'}</dd>
                  </dl>
                  <div className="actions">
                    <ActionButton variant="primary" icon="queue" onClick={() => { select(picked.wellId); navigate('/fila') }}>Abrir na fila</ActionButton>
                  </div>
                </Picked>
              )}
              <Overlay>
                <div className="modes" role="group" aria-label="O que as colunas mostram">
                  <button type="button" aria-pressed={mode === 'risk'} onClick={() => setMode('risk')}><Icon name="trend" size={15} className="" />R$ em risco</button>
                  <button type="button" aria-pressed={mode === 'radar'} onClick={() => { setPlaying(false); setMode('radar') }}><Icon name="radar" size={15} className="" />Radar {meta?.targetPeriod ? monthShort(meta.targetPeriod) : ''}</button>
                </div>
                {mode === 'risk' ? (
                  <div className="time">
                    <button type="button" className="play" aria-label={playing ? 'Pausar' : 'Reproduzir os meses'} onClick={play}><Icon name={playing ? 'pause' : 'play'} size={16} weight="fill" className="" /></button>
                    <input type="range" min={0} max={Math.max(0, periods.length - 1)} value={current} aria-label="Mês" onChange={(e) => { setPlaying(false); setIndex(Number(e.target.value)) }} />
                    <span className="month">{period ? monthShort(period) : '—'}</span>
                  </div>
                ) : (
                  <div className="time"><span>Altura e cor: chance de entrar em Investigar</span></div>
                )}
                <div className="legend">
                  {mode === 'risk' ? (
                    <>
                      <span><i style={{ background: 'rgb(214 128 28)' }} />Investigar</span>
                      <span><i style={{ background: 'rgb(23 121 111)' }} />Observar</span>
                      <span><i style={{ background: 'rgb(150 172 162)' }} />Pode esperar</span>
                    </>
                  ) : (
                    <span>baixa<span className="ramp" />alta</span>
                  )}
                </div>
              </Overlay>
            </Stage>
            {meta && meta.missing > 0 && (
              <Note>
                {fmt(meta.missing)} poços ficaram fora do mapa porque nem eles nem o campo deles têm coordenada na tabela da ANP.
              </Note>
            )}
          </Card>
        </>
      )}
    </MainScreenTemplate>
  )
}
