import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { getQueue } from '../api/ruma'
import type { FieldSummary, QueueItem } from '../api/types'
import { useApiData, useClampPage, useDebounced, usePage } from '../api/useApiData'
import { ExportButton } from '../components/ExportButton'
import { TextField } from '../components/forms'
import { Bento, NoDataState, PageTemplate } from '../components/screen'
import { Card, CardMessage, Clip, IconTile, ListRow, ListRows, StatusTag, TableCard, Tag, WellCell, type Column } from '../components/ui'
import { Ring, Sparkline, SquareScatter, type ScatterTone } from '../components/viz'
import { bbl, fmt, monthLabel, money, moneyShort, pct, share } from '../domain/format'
import { useParams, useRuma } from '../state/useRuma'
import { numeric, t } from '../theme/tokens'

const FieldDetail = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
  align-items: center;
  gap: 8px;
  padding: 14px 16px;
  border-radius: 18px;
  background: ${t.c.sunken};
  small { display: block; font-size: 11.5px; color: ${t.c.muted}; }
  b { font-size: 15px; font-weight: 600; letter-spacing: -0.02em; ${numeric} }
  .viz { display: flex; align-items: center; gap: 8px; font-size: 11px; color: ${t.c.muted}; }
`
const PAGE_SIZE = 15
const TONE: Partial<Record<QueueItem['status'], ScatterTone>> = { Investigar: 'accent', Observar: 'ink', 'Pode esperar': 'muted' }

function FieldStats({ s }: { s: FieldSummary }) {
  const params = useParams()
  return (
    <FieldDetail>
      <div><small>BSW</small><b>{share(s.bsw)}</b></div>
      <div><small>Operação</small><b>{share(s.uptime)}</b></div>
      <div><small>R$ em risco</small><b>{s.loss ? moneyShort(s.loss) : '—'}</b></div>
      <div className="viz">
        {s.series.length > 1 ? (
          <Sparkline values={s.series} width={84} label={`Evolução do campo ${s.field}`} />
        ) : (
          <>
            <Ring value={s.healthy} size={44} tone={s.healthy < params.fieldHealthyLow / 100 ? 'accent' : 'ink'}>{share(s.healthy)}</Ring>
            sem alerta
          </>
        )}
      </div>
    </FieldDetail>
  )
}

export function WellsPage() {
  const { hasData, status, error, summary, reload, loadedAt, settings, period, select, version } = useRuma()
  const [field, setField] = useState('')
  const [query, setQuery] = useState('')
  const search = useDebounced(query.trim(), 300)
  const [page, setPage] = usePage([settings.operator, settings.field, field, search].join('|'))
  const navigate = useNavigate()
  const fields = summary?.fields ?? []
  const totals = summary?.totals

  const wells = useApiData(
    hasData && settings.operator ? (signal) => getQueue(settings, { filterField: field || undefined, search, page, pageSize: PAGE_SIZE }, signal) : null,
    [hasData, settings.operator, settings.field, field, search, page, version],
  )
  useClampPage(wells.data?.meta, !wells.data?.data.length, page, setPage)

  // Os 200 poços com mais R$ em risco (do campo escolhido) para o gráfico de dispersão.
  const spread = useApiData(
    hasData && settings.operator ? (signal) => getQueue(settings, { filterField: field || undefined, page: 1, pageSize: 200 }, signal) : null,
    [hasData, settings.operator, settings.field, field, version],
  )
  const points = (spread.data?.data ?? [])
    .filter((r) => r.dev !== null && r.hours > 0)
    .map((r) => ({
      key: r.wellId,
      x: r.uptime,
      y: r.dev!,
      tone: TONE[r.status] ?? ('soft' as const),
      label: `${r.rank}º · ${r.wellId}`,
      detail: `${r.status} · ${money(r.loss)}/mês · operação ${share(r.uptime)} · ${pct(r.dev!)} vs. esperado`,
    }))
  const target = spread.data?.data.length ? spread.data.data.reduce((s, r) => s + r.targetUptime, 0) / spread.data.data.length : 0.9

  const columns: Column<QueueItem>[] = [
    { id: 'id', header: 'Poço', cell: (r) => <WellCell><b>{r.wellId}</b><small>{field ? (r.wellOperatorName !== r.wellId ? r.wellOperatorName : '—') : r.field}</small></WellCell> },
    { id: 'status', header: 'Situação', cell: (r) => <StatusTag status={r.status} /> },
    { id: 'oil', header: 'Petróleo', align: 'right', cell: (r) => <b style={{ fontWeight: 600 }}>{bbl(r.petroleum)}</b> },
    { id: 'water', header: 'Água', align: 'right', cell: (r) => bbl(r.water) },
    { id: 'bsw', header: 'BSW', align: 'right', cell: (r) => share(r.bsw), muted: true },
    { id: 'gas', header: 'Gás', align: 'right', cell: (r) => fmt(r.gas, 2), muted: true },
    { id: 'hours', header: 'Horas', align: 'right', cell: (r) => fmt(r.hours), muted: true },
    { id: 'inst', header: 'Instalação', cell: (r) => (r.installation ? <Clip title={r.installation}>{r.installation}</Clip> : '—'), muted: true },
  ]

  return (
    <PageTemplate
      eyebrow={period ? `${settings.operator} · ${monthLabel(period)}` : undefined}
      title="Poços"
      subtitle={summary && period ? `${fmt(summary.totals.wells)} poços em ${fields.length} ${fields.length === 1 ? 'campo' : 'campos'}. Produção e situação de cada um, campo a campo.` : 'Produção e situação dos poços por campo.'}
      actions={!!summary?.totals.wells && <ExportButton />}
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status}
      error={error}
      empty={(!hasData || !summary?.totals.wells) && <NoDataState />}
    >
      <Card
        icon="target"
        title="Onde está o problema"
        subtitle={`Os ${fmt(points.length)} poços com mais R$ em risco${field ? ` em ${field}` : ''}, por tempo operando e vazão contra o esperado`}
        info={<><p>Cada quadradinho é um poço. Para a direita, mais tempo produzindo no mês; para cima, vazão acima da curva esperada.</p><p>As linhas tracejadas são a meta de operação ({share(target)}) e a curva (0%). Quem está embaixo e à esquerda está parado e rendendo menos do que deveria. A cor é a situação: destaque para Investigar, grafite para Observar, cinza para Pode esperar. Clique num poço para abri-lo na fila.</p></>}
      >
        {points.length ? (
          <SquareScatter
            height={360}
            points={points}
            x={{ min: 0, max: 1, format: (n) => share(n), label: 'Tempo produzindo' }}
            y={{ min: -1, max: 0.5, format: (n) => (n > 0 ? '+' : '') + fmt(n * 100) + '%', label: 'Vazão vs. esperado', ticks: [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5] }}
            refX={target}
            refY={0}
            zones={['Parado, mas rende bem', 'Saudável', 'Parado e abaixo da curva', 'Opera, mas rende pouco']}
            onSelect={(id) => { select(id); navigate('/fila') }}
            aria-label="Poços por tempo produzindo e vazão contra o esperado"
          />
        ) : (
          <CardMessage>{spread.loading ? 'Carregando poços…' : spread.error ?? 'Nenhum poço com curva para comparar.'}</CardMessage>
        )}
      </Card>
      <Bento $cols="minmax(320px, 0.75fr) minmax(0, 1.7fr)" $align="stretch">
        <Card scrollFill title="Campos" subtitle="Clique num campo para filtrar a tabela" info="Petróleo em bbl/dia, média do mês. A etiqueta mostra quantos poços do campo estão em Investigar.">
          <ListRows>
            <ListRow
              leading={<IconTile icon="grid" tone={!field ? 'ink' : 'soft'} round />}
              title="Todos os campos"
              subtitle={`${fmt(totals?.wells ?? 0)} poços · ${fields.length} campos`}
              value={<>{bbl(totals?.petroleum ?? 0, 0)}<small>bbl/dia</small></>}
              active={!field}
              onClick={() => setField('')}
            />
            {fields.map((s) => (
              <ListRow
                key={s.field}
                leading={<IconTile icon="pin" tone={field === s.field ? 'ink' : 'soft'} round />}
                title={s.field}
                tag={s.investigate > 0 && <Tag tone="accent">{s.investigate}</Tag>}
                subtitle={`${fmt(s.producing)} de ${fmt(s.wells)} produzindo`}
                value={<>{bbl(s.petroleum, 0)}<small>bbl/dia</small></>}
                open={field === s.field}
                onToggle={(o) => setField(o ? s.field : '')}
              >
                <FieldStats s={s} />
              </ListRow>
            ))}
          </ListRows>
        </Card>
        <TableCard
          title={field || 'Todos os poços'}
          subtitle={field ? 'Poços do campo, na ordem da fila' : 'Médias diárias do mês, no formato da ANP'}
          info="Petróleo e água em bbl/dia, gás em mil m³/dia. Clique num poço para abrir na fila."
          toolbar={<TextField icon="search" type="search" aria-label="Buscar poço" placeholder="Buscar poço ou instalação…" value={query} onChange={(e) => setQuery(e.target.value)} />}
          table={{
            columns,
            rows: wells.data?.data ?? [],
            rowKey: (r) => r.wellId,
            pageSize: PAGE_SIZE,
            noun: 'poços',
            total: wells.data?.meta.total ?? 0,
            page,
            onPageChange: setPage,
            loading: wells.loading,
            onRowClick: (r) => {
              select(r.wellId)
              navigate('/fila')
            },
            emptyMessage: wells.error ?? 'Nenhum poço encontrado.',
          }}
        />
      </Bento>
    </PageTemplate>
  )
}
