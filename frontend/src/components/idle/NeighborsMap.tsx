import maplibregl, { type StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useRef, useState } from 'react'
import styled from 'styled-components'
import type { IdleNeighbor } from '../../api/types'
import { theme as t } from '../../theme/tokens'

const STYLES = {
  light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
}
const BLANK = (dark: boolean): StyleSpecification => ({
  version: 8,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': dark ? '#0e1415' : '#eef1ec' } }],
})

const Stage = styled.div`
  position: relative;
  height: 240px;
  border-radius: 12px;
  overflow: hidden;
  background: ${t.color.tint};
  .maplibregl-ctrl-attrib { font-size: 10px; }
  @media print { display: none; }
`
const Legend = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  margin-top: 8px;
  font-size: 11.5px;
  color: ${t.color.muted};
  i { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 5px; vertical-align: -1px; }
`

function useDark() {
  const read = () => document.documentElement.getAttribute('data-theme') === 'dark'
  const [dark, setDark] = useState(read)
  useEffect(() => {
    const obs = new MutationObserver(() => setDark(read()))
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => obs.disconnect()
  }, [])
  return dark
}

/** Poço parado (âmbar) e vizinhos produzindo (verde, tamanho pela vazão). Só os que têm coordenada. */
export function NeighborsMap({ wellId, latitude, longitude, neighbors }: { wellId: string; latitude: number; longitude: number; neighbors: IdleNeighbor[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const dark = useDark()
  const placed = neighbors.filter((n) => n.latitude !== null && n.longitude !== null)

  useEffect(() => {
    if (!ref.current) return
    const map = new maplibregl.Map({ container: ref.current, style: STYLES[dark ? 'dark' : 'light'], center: [longitude, latitude], zoom: 12, attributionControl: { compact: true } })
    let loaded = false
    map.on('error', () => {
      if (!loaded) {
        loaded = true
        map.setStyle(BLANK(dark))
      }
    })
    const maxRate = Math.max(1, ...placed.map((n) => n.rate ?? 0))
    const addLayers = () => {
      if (map.getSource('nb')) return
      map.addSource('nb', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: placed.map((n) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [n.longitude!, n.latitude!] },
            properties: { id: n.wellId, r: 5 + 11 * Math.sqrt((n.rate ?? 0) / maxRate), label: `${n.wellId} · ${n.rate === null ? 'operou pouco' : `${n.rate.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} bbl/d`}` },
          })),
        },
      })
      map.addSource('target', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'Point', coordinates: [longitude, latitude] }, properties: { id: wellId } } })
      map.addLayer({ id: 'nb', type: 'circle', source: 'nb', paint: { 'circle-radius': ['get', 'r'], 'circle-color': '#17796f', 'circle-opacity': 0.55, 'circle-stroke-color': '#17796f', 'circle-stroke-width': 1.5 } })
      map.addLayer({ id: 'target', type: 'circle', source: 'target', paint: { 'circle-radius': 9, 'circle-color': '#d6801c', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5 } })
      const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10 })
      map.on('mouseenter', 'nb', (e) => {
        map.getCanvas().style.cursor = 'pointer'
        const f = e.features?.[0]
        if (f) popup.setLngLat(e.lngLat).setText(String(f.properties?.label ?? '')).addTo(map)
      })
      map.on('mouseleave', 'nb', () => {
        map.getCanvas().style.cursor = ''
        popup.remove()
      })
    }
    map.on('load', () => {
      loaded = true
      addLayers()
    })
    map.on('styledata', () => map.isStyleLoaded() && addLayers())
    if (placed.length) {
      const lats = [latitude, ...placed.map((n) => n.latitude!)]
      const lons = [longitude, ...placed.map((n) => n.longitude!)]
      map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 36, duration: 0, maxZoom: 14 })
    }
    return () => map.remove()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wellId, latitude, longitude, dark, placed.length])

  return (
    <>
      <Stage ref={ref} role="img" aria-label={`Mapa de ${wellId} e ${placed.length} vizinhos produzindo`} />
      <Legend>
        <span><i style={{ background: '#d6801c' }} />Poço parado</span>
        <span><i style={{ background: '#17796f', opacity: 0.7 }} />Vizinho produzindo (tamanho = vazão)</span>
        {placed.length < neighbors.length && <span>{neighbors.length - placed.length} vizinho(s) do mesmo campo sem coordenada</span>}
      </Legend>
    </>
  )
}
