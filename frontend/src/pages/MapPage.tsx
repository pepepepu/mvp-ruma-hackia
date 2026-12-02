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
import { Card, Kpi, KpiStrip } from '../components/cards'
import { Icon } from '../components/Icon'
import { ActionButton, EmptyState, MainScreenTemplate, NoDataState, ScrollColumn, Split } from '../components/screen'
import { useToast } from '../components/toast'
import { fmt, moneyShort, monthShort } from '../domain/format'
import { useRuma } from '../state/useRuma'
import { MOBILE, theme as t } from '../theme/tokens'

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

/** Mapa: ocupa o resto do card numa tela limitada a 100dvh. */
const Stage = styled.div`
  position: relative;
  flex: 1;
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
  .time { flex: 1 1 260px; display: flex; align-items: center; gap: 10px; min-width: 0; }
  .time input { flex: 1; accent-color: ${t.color.primary}; min-width: 0; padding: 0; border: 0; background: none; }
  .time .month { min-width: 64px; font-weight: 700; font-size: 13px; color: ${t.color.text}; text-align: right; }
  .play { width: 38px; height: 38px; padding: 0; display: grid; place-items: center; border-radius: 10px; }
  .legend { display: flex; flex-wrap: wrap; gap: 6px 12px; font-size: 11.5px; color: ${t.color.muted}; }
  .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; vertical-align: -1px; }
  ${MOBILE} { left: 8px; right: 8px; bottom: 8px; padding: 10px; .legend { display: none; } }
`
/** Poço escolhido no mapa: rótulo → valor, como no painel da Fila. */
const Picked = styled.dl`
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px 12px;
  margin: 0 0 16px;
  font-size: 13px;
  dt { color: ${t.color.muted}; }
  dd { margin: 0; text-align: right; font-weight: 600; color: ${t.color.text}; font-variant-numeric: tabular-nums; }
  dd.risk { color: ${t.color.danger}; font-weight: 700; }
`
/** Lista clicável dos maiores riscos do mês. */
const Top = styled.ol`
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  li + li { border-top: 1px solid ${t.color.borderSoft}; }
  button { width: 100%; display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 10px 6px; border: 0; border-radius: 8px; background: none; text-align: left; color: ${t.color.text}; cursor: pointer; }
  button:hover { background: ${t.color.rowHover}; }
  button[aria-pressed='true'] { background: ${t.color.rowSelected}; }
  .n { font-size: 12px; font-weight: 600; color: ${t.color.subtle}; font-variant-numeric: tabular-nums; }
  .w { min-width: 0; }
  .w b { display: block; font-size: 13px; }
  .w small { display: block; font-size: 10.5px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: ${t.color.muted}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .v { font-size: 13px; font-weight: 700; color: ${t.color.danger}; font-variant-numeric: tabular-nums; }
`
const Hint = styled.p`
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: ${t.color.muted};
`
const Clear = styled.button`
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: none;
  color: ${t.color.subtle};
  &:hover { background: ${t.color.tint}; color: ${t.color.text}; }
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
        const h = period ? byPeriod.get(w.wellId)?.get(period) : undefined
        return h ? 80 + Math.sqrt(h.loss / maxLoss) * 7000 : 0
      },
      getFillColor: (w) => {
        const h = period ? byPeriod.get(w.wellId)?.get(period) : undefined
        if (!h) return [0, 0, 0, 0]
        const c = COLORS[h.alert] ?? COLORS['Pode esperar']!
        return w.placement === 'exact' ? c : ([c[0], c[1], c[2], Math.round(c[3] * 0.6)] as RGBA)
      },
      updateTriggers: { getElevation: [period, maxLoss], getFillColor: [period] },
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
          style: { background: 'var(--c-surface)', color: 'var(--c-text)', border: '1px solid var(--c-border)', borderRadius: '10px', fontSize: '12px', padding: '8px 10px', boxShadow: '0 8px 24px rgba(0,0,0,.12)' },
        }
      },
    })
  }, [wells, period, byPeriod, maxLoss, dark, zoom])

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

  return (
    <MainScreenTemplate
      fit
      title="Mapa do risco"
      info="Cada coluna é um poço. A altura é o R$ em risco do mês e a cor é a situação. Dê play para ver o risco se mover nos últimos meses."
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
            <KpiStrip>
              <Kpi label={period ? `R$ em risco em ${monthShort(period)}` : 'R$ em risco'} value={moneyShort(monthTotals?.loss ?? 0)} tone="danger" icon="trend" info="Soma das colunas do mês no mapa." />
              <Kpi label="Em Investigar" tone="amber" icon="alert" value={fmt(monthTotals?.investigate ?? 0)} unit="poços" hint="colunas laranja" />
              <Kpi label="Poços no mapa" tone="blue" icon="pin" value={fmt(wells.length)} info={`${fmt(meta.exact)} na posição exata e ${fmt(meta.approximate)} no centro do campo.${meta.missing > 0 ? ` ${fmt(meta.missing)} ficaram fora porque nem eles nem o campo têm coordenada na ANP.` : ''}`} />
            </KpiStrip>
          )}
          <Split $cols="minmax(0, 1fr) minmax(300px, 340px)">
            <Card fill padding="sm">
              <Stage>
                <div ref={container} style={{ position: 'absolute', inset: 0 }} />
                <Overlay>
                  <div className="time">
                    <button type="button" className="play" aria-label={playing ? 'Pausar' : 'Reproduzir os meses'} onClick={play}><Icon name={playing ? 'pause' : 'play'} size={16} weight="fill" className="" /></button>
                    <input type="range" min={0} max={Math.max(0, periods.length - 1)} value={current} aria-label="Mês" onChange={(e) => { setPlaying(false); setIndex(Number(e.target.value)) }} />
                    <span className="month">{period ? monthShort(period) : '—'}</span>
                  </div>
                  <div className="legend">
                    <span><i style={{ background: 'rgb(214 128 28)' }} />Investigar</span>
                    <span><i style={{ background: 'rgb(23 121 111)' }} />Observar</span>
                    <span><i style={{ background: 'rgb(150 172 162)' }} />Pode esperar</span>
                  </div>
                </Overlay>
              </Stage>
            </Card>

            <ScrollColumn>
              <Card
                eyebrow="Poço selecionado"
                title={picked ? picked.wellId : 'Nenhum poço'}
                subtitle={picked?.field}
                actions={picked && <Clear type="button" aria-label="Limpar seleção" onClick={() => setPicked(null)}><Icon name="close" size={16} className="" /></Clear>}
              >
                {picked ? (
                  <>
                    <Picked>
                      <dt>R$ em risco</dt><dd className="risk">{moneyShort(picked.loss)}</dd>
                      <dt>Situação</dt><dd>{picked.status}</dd>
                      <dt>Posição na fila</dt><dd>{picked.rank}º</dd>
                      <dt>Localização</dt><dd>{picked.placement === 'exact' ? 'exata' : 'centro do campo'}</dd>
                    </Picked>
                    <ActionButton variant="primary" icon="queue" onClick={() => { select(picked.wellId); navigate('/fila') }}>Abrir na fila</ActionButton>
                  </>
                ) : (
                  <Hint>Clique numa coluna do mapa ou num poço da lista abaixo.</Hint>
                )}
              </Card>
              <Card title={period ? `Maiores riscos em ${monthShort(period)}` : 'Maiores riscos'} info="Os 10 poços com mais R$ em risco no mês mostrado no mapa. Clique para ir até o poço.">
                {top.length ? (
                  <Top>
                    {top.map(({ w, h }, i) => (
                      <li key={w.wellId}>
                        <button type="button" aria-pressed={picked?.wellId === w.wellId} onClick={() => focusWell(w)}>
                          <span className="n">{i + 1}</span>
                          <span className="w"><b>{w.wellId}</b><small>{w.field}</small></span>
                          <span className="v">{moneyShort(h!.loss)}</span>
                        </button>
                      </li>
                    ))}
                  </Top>
                ) : (
                  <Hint>Nenhum poço com R$ em risco neste mês.</Hint>
                )}
              </Card>
            </ScrollColumn>
          </Split>
        </>
      )}
    </MainScreenTemplate>
  )
}
