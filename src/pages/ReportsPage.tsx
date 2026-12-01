import { useMemo } from 'react'
import styled from 'styled-components'
import { Card, StatCard, StatGrid, TableCard } from '../components/cards'
import { ExportButton } from '../components/ExportButton'
import { ReportButton } from '../components/ReportButton'
import { MainScreenTemplate, NoDataState } from '../components/screen'
import { BarList } from '../components/viz'
import { bswOf, statusOf, summarizeFields, totalLoss, totalOf } from '../domain/analysis'
import { bbl, fmt, money, monthLabel, moneyShort, share } from '../domain/format'
import { useRuma } from '../state/useRuma'

const Grid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
  @media (max-width: 1100px) { grid-template-columns: 1fr; }
`
export function ReportsPage() {
  const { base, status, ranked, decisions, reload, loadedAt, period, settings } = useRuma()
  const fields = useMemo(() => summarizeFields(ranked, decisions), [ranked, decisions])
  const oil = totalOf(ranked, 'petroleum')
  const water = totalOf(ranked, 'water')
  const decided = ranked.filter((r) => Object.hasOwn(decisions, r.id)).length
  const top = ranked.filter((r) => r.loss > 0).slice(0, 8)

  return (
    <MainScreenTemplate
      icon="report"
      eyebrow="Análise"
      title="Relatórios"
      subtitle={base && period ? `Fechamento de ${monthLabel(period)} · ${settings.operator}${settings.field ? ' · ' + settings.field : ''}` : 'Fechamento mensal da triagem.'}
      actions={base && ranked.length > 0 && (
        <>
          <ExportButton label="Exportar fila em CSV" />
          <ReportButton />
        </>
      )}
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status === 'loading' ? 'loading' : 'ready'}
      empty={(!base || !ranked.length) && <NoDataState />}
    >
      <StatGrid data-reveal>
        <StatCard label="Petróleo" value={bbl(oil, 0)} hint="bbl/dia no mês" icon="oil" />
        <StatCard label="Água" value={bbl(water, 0)} hint={`bbl/dia · BSW ${share(bswOf(oil, water))}`} icon="water" />
        <StatCard label="Perda estimada" value={moneyShort(totalLoss(ranked))} hint="por mês" icon="trend" tone="amber" />
        <StatCard label="Decisões" value={fmt(decided)} hint={`de ${fmt(ranked.filter((r) => statusOf(r, decisions) !== 'Pode esperar').length)} alertas`} icon="work" />
      </StatGrid>
      <Grid data-reveal>
        <TableCard
          title="Resumo por campo"
          subtitle="Ordenado pela produção de petróleo"
          icon="pin"
          reveal={false}
          table={{
            rows: fields,
            rowKey: (f) => f.field,
            noun: 'campos',
            pageSize: 10,
            columns: [
              { id: 'f', header: 'Campo', cell: (f) => <strong>{f.field}</strong> },
              { id: 'w', header: 'Poços', align: 'right', cell: (f) => `${fmt(f.producing)}/${fmt(f.wells)}`, muted: true },
              { id: 'o', header: 'Petróleo', align: 'right', cell: (f) => bbl(f.petroleum, 0) },
              { id: 'b', header: 'BSW', align: 'right', cell: (f) => share(f.bsw) },
              { id: 'u', header: 'Operação', align: 'right', cell: (f) => share(f.uptime) },
              { id: 'i', header: 'Investigar', align: 'right', cell: (f) => (f.investigate ? <span className="pill amber">{f.investigate}</span> : '—') },
              { id: 'l', header: 'Perda/mês', align: 'right', cell: (f) => (f.loss ? money(f.loss) : '—') },
            ],
          }}
        />
        <Card title="Maiores perdas" subtitle="Poços com mais petróleo deixado de produzir" icon="trend" reveal={false}>
          <BarList items={top.map((r) => ({ key: r.id, label: r.id, value: r.loss, display: moneyShort(r.loss), detail: `${r.well.field} · ${statusOf(r, decisions)}`, highlight: statusOf(r, decisions) === 'Investigar' }))} />
        </Card>
      </Grid>
    </MainScreenTemplate>
  )
}
