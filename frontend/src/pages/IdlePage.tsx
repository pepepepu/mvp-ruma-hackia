import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import styled from 'styled-components'
import { getIdle, getIdleAreas, type IdleScope } from '../api/ruma'
import type { IdleItem, IdleLayer } from '../api/types'
import { useApiData, useClampPage, useDebounced, usePage } from '../api/useApiData'
import { SelectField, TextField } from '../components/forms'
import { DossierModal } from '../components/idle/DossierModal'
import { IdleWellPanel } from '../components/idle/IdleWellPanel'
import { ConfidencePill, DecisionPill } from '../components/idle/pills'
import { Bento, NoDataState, PageTemplate, Sticky } from '../components/screen'
import { Button, Card, CardMessage, Kpi, KpiColumn, KpiColumns, Money, Segmented, TableCard, WellCell, type Column, type SortState } from '../components/ui'
import { bbl, fmt, money, moneyShort, monthLabel, share } from '../domain/format'
import { useRuma } from '../state/useRuma'
import { numeric, t } from '../theme/tokens'

type Mode = 'operator' | 'area'
const PAGE_SIZE = 20

const Name = styled.span`
  display: flex;
  align-items: center;
  gap: 6px;
`
/** Tabela dos melhores poços no dossiê da área (sai também na impressão). */
const Top = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
  ${numeric}
  th, td { padding: 8px 6px; border-bottom: 1px solid ${t.c.lineSoft}; text-align: left; }
  th { font-weight: 500; color: ${t.c.muted}; }
  td { color: ${t.c.text2}; }
`

const MODES: { value: Mode; label: string }[] = [
  { value: 'operator', label: 'Minha operadora' },
  { value: 'area', label: 'Por campo ou bacia' },
]
const LAYERS: { value: IdleLayer; label: string }[] = [
  { value: 'history', label: 'Com histórico' },
  { value: 'registry', label: 'Só cadastro' },
]

export default function IdlePage() {
  const { hasData, status, error, settings, reload, loadedAt, version } = useRuma()
  const [params, setParams] = useSearchParams()
  const [mode, setMode] = useState<Mode>('operator')
  const [area, setArea] = useState('')
  const [layer, setLayer] = useState<IdleLayer>('history')
  const [discarded, setDiscarded] = useState(false)
  const filter = discarded ? 'discarded' : 'active'
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortState | null>(null)
  const [rev, setRev] = useState(0)
  const [selected, setSelected] = useState<string | null>(params.get('poco'))
  const [areaDossier, setAreaDossier] = useState(false)
  const search = useDebounced(query.trim(), 300)

  const areas = useApiData(hasData && mode === 'area' ? (signal) => getIdleAreas(signal) : null, [hasData, mode, version])
  const areaValue = area || (areas.data?.fields[0] ? `field:${areas.data.fields[0].field}` : '')
  const scope: IdleScope | null = useMemo(() => {
    if (mode === 'operator') return settings.operator ? { operator: settings.operator, field: settings.field || undefined } : null
    if (!areaValue) return null
    const [kind, ...rest] = areaValue.split(':')
    return kind === 'basin' ? { basin: rest.join(':') } : { field: rest.join(':') }
  }, [mode, settings.operator, settings.field, areaValue])
  const scopeKey = JSON.stringify(scope)

  const [page, setPage] = usePage([scopeKey, layer, filter, search, sort?.id, sort?.dir].join('|'))
  const list = useApiData(
    hasData && scope
      ? (signal) => getIdle(scope, { layer, status: filter, search: search || undefined, sort: (sort?.id as 'revenue' | 'idle' | undefined) ?? 'score', page, pageSize: PAGE_SIZE }, signal)
      : null,
    [hasData, scopeKey, layer, filter, search, sort?.id, page, version, rev],
  )
  useClampPage(list.data?.meta, !list.data?.data.length, page, setPage)
  const meta = list.data?.meta
  const rows = list.data?.data ?? []
  const evaluation = meta?.evaluation ?? null

  // Poço aberto: o escolhido (ou o que veio pela URL, mesmo fora da página); senão, o primeiro da lista.
  const current = selected && (selected === params.get('poco') || rows.some((r) => r.wellId === selected)) ? selected : (rows[0]?.wellId ?? null)

  const pick = (r: IdleItem) => {
    setSelected(r.wellId)
    if (params.get('poco')) setParams({}, { replace: true })
    if (innerWidth < 960) setTimeout(() => document.getElementById('idle-detail')?.scrollIntoView({ behavior: 'smooth' }))
  }
  const toggleSort = (id: string) => setSort((cur) => (cur?.id !== id ? { id, dir: 'desc' } : null))

  const audience = mode === 'operator' ? 'operator' : 'buyer'
  const scopeLabel = mode === 'operator' ? `${settings.operator}${settings.field ? ' · ' + settings.field : ''}` : areaValue.replace(/^field:/, 'Campo ').replace(/^basin:/, 'Bacia ')
  const top = useApiData(areaDossier && scope ? (signal) => getIdle(scope, { layer: 'history', status: 'active', page: 1, pageSize: 10 }, signal) : null, [areaDossier, scopeKey, version, rev])

  const history = layer === 'history'
  const columns: Column<IdleItem>[] = [
    {
      id: 'id',
      header: 'Poço',
      cell: (r) => (
        <WellCell>
          <Name><b>{r.wellId}</b>{r.decision && <DecisionPill status={r.decision.status} />}</Name>
          <small title={`${r.field} · ${r.operator}`}>{mode === 'area' ? `${r.operator || '—'} · ${r.field}` : r.field}</small>
        </WellCell>
      ),
    },
    history
      ? { id: 'idle', header: 'Parado há', align: 'right', sortable: true, muted: true, cell: (r) => `${r.monthsIdle} ${r.monthsIdle === 1 ? 'mês' : 'meses'}` }
      : { id: 'peers', header: 'Vizinhos', align: 'right', muted: true, cell: (r) => fmt(r.peers) },
    { id: 'probable', header: 'Ao reativar', align: 'right', cell: (r) => <span title={`Faixa de ${bbl(r.low)} a ${bbl(r.high)} bbl/d`}>{bbl(r.probable)} bbl/d</span> },
    { id: 'revenue', header: 'R$ por ano', align: 'right', sortable: true, cell: (r) => <Money $zero={!r.revenueYear}>{moneyShort(r.revenueYear)}</Money> },
    { id: 'conf', header: 'Confiança', cell: (r) => <ConfidencePill level={r.confidence} compact /> },
  ]

  return (
    <PageTemplate
      eyebrow={meta?.period ? `${scopeLabel} · produção até ${monthLabel(meta.period)}` : undefined}
      title="Poços parados"
      subtitle="Poços fechados cujos vizinhos continuam produzindo: quanto devem render se voltarem e por que pararam."
      info="Poços que já produziram e estão parados, com vizinhos parecidos (mesmo campo ou raio, profundidade parecida) ainda produzindo. A estimativa de reativação vem de casos reais de poços que voltaram a produzir no período. O custo da intervenção não entra."
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status}
      error={error}
      empty={!hasData && <NoDataState />}
      actions={
        <>
          <Segmented aria-label="Escopo" items={MODES} value={mode} onChange={setMode} />
          {mode === 'area' && areas.data && (
            <SelectField
              icon="pin"
              aria-label="Campo ou bacia"
              value={areaValue}
              onChange={setArea}
              options={[
                ...areas.data.fields.map((f) => ({ value: `field:${f.field}`, label: `Campo ${f.field} · ${f.history} parados` })),
                ...areas.data.basins.map((b) => ({ value: `basin:${b.basin}`, label: `Bacia ${b.basin} · ${b.history} parados` })),
              ]}
            />
          )}
          <Button icon={mode === 'area' ? 'deal' : 'report'} variant="solid" disabled={!scope || !meta?.totals.history.wells} onClick={() => setAreaDossier(true)}>
            Dossiê da área
          </Button>
        </>
      }
    >
      {meta && (
        <Card tone="sunken">
          <KpiColumns $cols={3}>
            <KpiColumn $tone="accent">
              <Kpi size="lg" label="Poços parados" value={meta.totals.history.wells} format={(n) => fmt(Math.round(n))} info="Poços que produziram no período e estão parados há o mínimo de meses definido em Parâmetros, fora os descartados. Os fechados só no cadastro da ANP ficam na camada &quot;Só cadastro&quot;." />
            </KpiColumn>
            <KpiColumn $tone="ink">
              <Kpi size="lg" label="Receita provável por ano se reativados" value={meta.totals.history.revenueYear} format={moneyShort} info={`${bbl(meta.totals.history.probable, 0)} bbl/d prováveis × 365 dias × ${share(meta.evaluation?.uptime ?? 1)} do tempo operando (média dos poços produzindo no último mês) × preço do barril (Parâmetros). Não desconta o custo da intervenção.`} />
            </KpiColumn>
            <KpiColumn>
              <Kpi size="lg" label="Vazão provável somada" value={meta.totals.history.probable} format={(n) => bbl(n, 0)} unit="bbl/d" hint="por dia produzido, ao reativar" />
            </KpiColumn>
          </KpiColumns>
        </Card>
      )}
      <Bento $cols="minmax(0, 1.55fr) minmax(360px, 1fr)">
        <TableCard
          title={discarded ? 'Descartados' : history ? 'Parados com potencial' : 'Fechados só no cadastro'}
          info={history ? 'Ordenados pela receita provável × confiança (alta 1, média 0,75, baixa 0,5). Passe o mouse em "Ao reativar" para ver a faixa.' : 'Fechados na Tabela de Poços da ANP, sem produção no período. Estimativa pela vazão dos vizinhos com desconto: confiança sempre baixa, fora do ranking principal.'}
          actions={<Button variant="ghost" size="sm" icon={discarded ? 'prev' : 'trash'} onClick={() => setDiscarded((d) => !d)}>{discarded ? 'Voltar' : 'Descartados'}</Button>}
          toolbar={
            <>
              <TextField icon="search" type="search" aria-label="Buscar poço" placeholder="Buscar poço, campo ou operadora…" value={query} onChange={(e) => setQuery(e.target.value)} />
              <Segmented aria-label="Camada" items={LAYERS} value={layer} onChange={(v) => { setLayer(v); setSort(null) }} />
            </>
          }
          table={{
            columns,
            rows,
            rowKey: (r) => r.wellId,
            onRowClick: pick,
            selectedKey: current ?? undefined,
            pageSize: PAGE_SIZE,
            noun: 'poços',
            total: meta?.total ?? 0,
            page,
            onPageChange: setPage,
            loading: list.loading,
            sort: { value: sort, onChange: toggleSort },
            emptyMessage: list.error ?? (scope ? 'Nenhum poço parado com esses filtros.' : 'Escolha a operadora, o campo ou a bacia.'),
          }}
        />
        <Sticky id="idle-detail">
          {current ? (
            <IdleWellPanel key={current} wellId={current} evaluation={evaluation} audience={audience} onChanged={() => setRev((r) => r + 1)} />
          ) : (
            <Card title="Poço parado"><CardMessage icon="power">Escolha um poço na lista.</CardMessage></Card>
          )}
        </Sticky>
      </Bento>

      {scope && (
        <DossierModal
          open={areaDossier}
          onClose={() => setAreaDossier(false)}
          input={{ ...scope, audience }}
          title={`Dossiê de poços parados · ${scopeLabel}`}
          eyebrow={audience === 'buyer' ? 'Para quem avalia o campo' : 'Para a operação'}
        >
          {!!top.data?.data.length && (
            <>
              <h3>Os {top.data.data.length} de maior potencial</h3>
              <Top>
                <tbody>
                  <tr><th>Poço</th><th>Campo</th><th>Parado há</th><th>Provável</th><th>R$ por ano</th><th>Confiança</th></tr>
                  {top.data.data.map((w) => (
                    <tr key={w.wellId}><td>{w.wellId}</td><td>{w.field}</td><td>{w.monthsIdle} meses</td><td>{bbl(w.probable)} bbl/d ({bbl(w.low)} a {bbl(w.high)})</td><td>{money(w.revenueYear)}</td><td>{w.confidence}</td></tr>
                  ))}
                </tbody>
              </Top>
            </>
          )}
        </DossierModal>
      )}
    </PageTemplate>
  )
}
