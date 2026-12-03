import { getNeighbors, getQueueWell, getWellOptions } from '../api/ruma'
import type { NeighborWell } from '../api/types'
import { useApiData, usePage } from '../api/useApiData'
import { SelectField } from '../components/forms'
import { Bento, NoDataState, PageTemplate, Stack } from '../components/screen'
import { Card, CardMessage, Kpi, KpiColumn, KpiColumns, TableCard, Tag, WellCell } from '../components/ui'
import { BarList, Meter, SquareScatter } from '../components/viz'
import { niceTicks } from '../components/viz/geometry'
import { bbl, fmt, pct, share } from '../domain/format'
import { peerCriterionText } from '../domain/peers'
import { useRuma } from '../state/useRuma'

const PAGE_SIZE = 20

export function NeighborsPage() {
  const { hasData, status, error, currentId, select, reload, loadedAt, settings, version, params } = useRuma()
  const uptimeGap = (params?.uptimeGap ?? 0) / 100
  const waterMargin = (params?.waterMargin ?? 0) / 100
  const [page, setPage] = usePage(currentId ?? '')

  const options = useApiData(settings.operator ? (signal) => getWellOptions(settings, signal) : null, [settings.operator, settings.field, version])
  const detail = useApiData(currentId ? (signal) => getQueueWell(settings, currentId, signal) : null, [currentId, settings.operator, settings.field, version])
  const neighbors = useApiData(currentId ? (signal) => getNeighbors(currentId, page, PAGE_SIZE, signal) : null, [currentId, page, version])

  const r = detail.data?.wellId === currentId ? detail.data : undefined
  const nb = neighbors.data?.wellId === currentId ? neighbors.data : undefined
  const multi = !!nb?.previousPeriod
  const peerPts = (nb?.peers.data ?? []).filter((w) => w.baseRate !== null && w.rate !== null)
  const scaleMax = niceTicks(Math.max(1, ...peerPts.flatMap((w) => [w.baseRate!, w.rate!]), nb?.baseRate ?? 0, r?.rate ?? 0) * 1.05, 4)
  const below = r && r.rate !== null && r.peers.rate !== null ? r.rate < r.peers.rate : false

  return (
    <PageTemplate
      eyebrow={nb ? `Bacia ${nb.basin}${r ? ' · ' + r.field : ''}` : undefined}
      title="Poços parecidos"
      subtitle="Cada poço comparado com poços de mesma bacia e idade, inclusive de outras operadoras."
      info={nb ? peerCriterionText(nb, nb.basin, r?.state ?? '') : 'Compare um poço com poços parecidos de outras operadoras.'}
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status}
      error={error}
      empty={(!hasData || !currentId) && <NoDataState />}
      actions={!!options.data?.data.length && currentId && (
        <SelectField
          icon="well"
          aria-label="Poço de referência"
          value={currentId}
          onChange={select}
          options={options.data.data.map((w) => ({ value: w.wellId, label: `${w.rank}º · ${w.wellId} · ${w.field}` }))}
        />
      )}
    >
      {!r || !nb ? (
        <Card title={currentId ?? 'Poço'}>
          <CardMessage>{detail.error ?? neighbors.error ?? 'Carregando poços parecidos…'}</CardMessage>
        </Card>
      ) : (
        <>
          <Bento $cols="minmax(0, 1.2fr) minmax(0, 1fr)" $align="stretch">
            <Card
              hero
              icon="target"
              eyebrow="Seu poço × parecidos"
              title={r.wellId}
              subtitle={`${r.field} · ${settings.operator}`}
              actions={below && <Tag tone="accent">Abaixo dos parecidos</Tag>}
              padding="lg"
            >
              <KpiColumns $cols={2}>
                <KpiColumn $tone={below ? 'accent' : 'ink'}>
                  <Kpi size="lg" label="Vazão por dia produzido" value={r.rate === null ? '—' : bbl(r.rate)} unit={r.rate === null ? undefined : 'bbl/d'} />
                </KpiColumn>
                <KpiColumn>
                  <Kpi size="lg" label="Mediana dos parecidos" value={r.peers.rate === null ? '—' : bbl(r.peers.rate)} unit={r.peers.rate === null ? undefined : 'bbl/d'} hint={`${fmt(nb.peers.meta.total)} poços comparados`} />
                </KpiColumn>
              </KpiColumns>
            </Card>
            <Card title="Comparação" subtitle="A marca preta é a mediana dos parecidos">
              <Stack $gap={22}>
                <Meter label="Tempo produzindo" value={r.uptime} display={share(r.uptime)} reference={r.peers.uptime} referenceLabel={`Parecidos: ${share(r.peers.uptime)}`} tone={r.peers.uptime !== null && r.uptime < r.peers.uptime - uptimeGap ? 'accent' : 'ink'} />
                <Meter label="Água no fluido (BSW)" value={r.bsw} display={share(r.bsw)} reference={r.peers.bsw} referenceLabel={`Parecidos: ${share(r.peers.bsw)}`} tone={r.bsw !== null && r.peers.bsw !== null && r.bsw - r.peers.bsw >= waterMargin ? 'accent' : 'ink'} />
                {r.peers.factor !== null && (
                  <Meter label="Variação no mês" value={0.5 + (r.previous ? r.petroleum / r.previous - 1 : 0)} display={r.previous ? pct(r.petroleum / r.previous - 1) : '—'} reference={0.5 + r.peers.factor - 1} referenceLabel={`Parecidos: ${pct(r.peers.factor - 1)}`} />
                )}
              </Stack>
            </Card>
          </Bento>

          <Bento $cols="minmax(0, 1.5fr) minmax(320px, 1fr)" $align="stretch">
            <Card
              title="Seu poço no meio dos parecidos"
              subtitle="Vazão base × vazão no mês, em bbl por dia produzido"
              info={<><p>Cada quadradinho cinza é um poço parecido; o quadrado maior, na cor de destaque, é {r.wellId}. Para a direita, maior a vazão base (o patamar do poço); para cima, maior a vazão no mês.</p><p>A diagonal tracejada é "rendeu o mesmo que o patamar". Abaixo dela, o poço rendeu menos do que costuma. Passe o mouse para ver cada poço.</p></>}
            >
              {peerPts.length ? (
                <SquareScatter
                  height={470}
                  diagonal
                  points={[
                    ...peerPts.map((w) => ({ key: w.wellId, x: w.baseRate!, y: w.rate!, tone: (w.rate! < w.baseRate! ? 'ink' : 'muted') as 'ink' | 'muted', label: w.wellId, detail: `${w.operator} · base ${bbl(w.baseRate!)} → ${bbl(w.rate!)} bbl/d` })),
                    ...(r.rate !== null && nb.baseRate !== null ? [{ key: r.wellId, x: nb.baseRate, y: r.rate, tone: 'accent' as const, focus: true, label: `${r.wellId} (seu poço)`, detail: `base ${bbl(nb.baseRate)} → ${bbl(r.rate)} bbl/d` }] : []),
                  ]}
                  x={{ min: 0, max: scaleMax.at(-1)!, ticks: scaleMax, format: (n) => bbl(n, 0), label: 'Vazão base' }}
                  y={{ min: 0, max: scaleMax.at(-1)!, ticks: scaleMax, format: (n) => bbl(n, 0), label: 'Vazão no mês' }}
                  zones={['Acima do patamar', undefined, undefined, 'Abaixo do patamar']}
                  aria-label="Vazão base e vazão no mês dos poços parecidos"
                />
              ) : (
                <CardMessage>Os parecidos desta página não têm vazão para comparar.</CardMessage>
              )}
            </Card>
            <Card title={`Operadoras na bacia ${nb.basin}`} subtitle="Petróleo no mês, em bbl/dia" info="Petróleo total no mês (bbl/dia), mediana por poço e BSW">
              <BarList
                items={nb.operators.slice(0, 8).map((o) => ({
                  key: o.operator,
                  label: o.operator,
                  value: o.petroleum,
                  display: bbl(o.petroleum, 0),
                  highlight: o.operator === settings.operator,
                  detail: `${fmt(o.wells)} poços · ${o.perWell === null ? '—' : bbl(o.perWell)} bbl/d por poço · BSW ${share(o.bsw)} · operação ${share(o.uptime)}`,
                }))}
              />
            </Card>
          </Bento>
          <TableCard
            title="Lista de parecidos"
            subtitle={`${fmt(nb.peers.meta.total)} poços · bbl por dia produzido`}
            info={`Do mais próximo ao mais distante da vazão base de ${r.wellId}${nb.baseRate !== null ? ` (${bbl(nb.baseRate)} bbl por dia produzido)` : ''}.`}
            table={{
              rows: nb.peers.data,
              rowKey: (w) => w.wellId,
              noun: 'poços parecidos',
              pageSize: PAGE_SIZE,
              total: nb.peers.meta.total,
              page,
              onPageChange: setPage,
              loading: neighbors.loading,
              columns: [
                { id: 'id', header: 'Poço', cell: (w) => <WellCell><b>{w.wellId}</b><small title={`${w.operator} · ${w.field}`}>{w.operator} · {w.field}</small></WellCell> },
                { id: 'base', header: 'Vazão base', align: 'right', cell: (w) => bbl(w.baseRate), muted: true },
                { id: 'rate', header: 'Vazão no mês', align: 'right', cell: (w) => <b style={{ fontWeight: 600 }}>{w.rate === null ? '—' : bbl(w.rate)}</b> },
                { id: 'oil', header: 'Petróleo', align: 'right', cell: (w) => bbl(w.petroleum) },
                { id: 'bsw', header: 'BSW', align: 'right', cell: (w) => share(w.bsw), muted: true },
                { id: 'up', header: 'Operação', align: 'right', cell: (w) => share(w.uptime), muted: true },
                ...(multi ? [{ id: 'var', header: 'Variação', align: 'right' as const, cell: (w: NeighborWell) => (w.change === null ? '—' : pct(w.change)) }] : []),
              ],
            }}
          />
        </>
      )}
    </PageTemplate>
  )
}
