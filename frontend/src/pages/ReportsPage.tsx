import styled from 'styled-components'
import { Card, StatCard, StatGrid, TableCard } from '../components/cards'
import { ExportButton } from '../components/ExportButton'
import { ReportButton } from '../components/ReportButton'
import { MainScreenTemplate, NoDataState } from '../components/screen'
import { BarList } from '../components/viz'
import { bbl, fmt, money, monthLabel, moneyShort, share } from '../domain/format'
import { useRuma } from '../state/useRuma'

const Grid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
  @media (max-width: 1100px) { grid-template-columns: 1fr; }
`

/** Fechamento do mês. Tudo vem do resumo da fila (GET /api/v1/queue/summary), já carregado no estado global. */
export function ReportsPage() {
  const { hasData, status, error, summary, reload, loadedAt, period, settings } = useRuma()
  const totals = summary?.totals
  const fields = summary?.fields ?? []
  const top = (summary?.topLosses ?? []).slice(0, 8)

  return (
    <MainScreenTemplate
      icon="report"
      eyebrow="Análise"
      title="Relatórios"
      subtitle={period ? `Fechamento de ${monthLabel(period)} · ${settings.operator}${settings.field ? ' · ' + settings.field : ''}` : 'Fechamento mensal da triagem.'}
      actions={!!totals?.wells && (
        <>
          <ExportButton label="Exportar fila em CSV" />
          <ReportButton />
        </>
      )}
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status}
      error={error}
      empty={(!hasData || !totals?.wells) && <NoDataState />}
    >
      {totals && (
        <>
          <StatGrid data-reveal>
            <StatCard label="Petróleo" value={bbl(totals.petroleum, 0)} hint="bbl/dia no mês" icon="oil" />
            <StatCard label="Água" value={bbl(totals.water, 0)} hint={`bbl/dia · BSW ${share(totals.bsw)}`} icon="water" />
            <StatCard label="R$ em risco" value={moneyShort(totals.loss)} hint="por mês" icon="trend" tone="amber" />
            <StatCard label="Decisões" value={fmt(totals.decided)} hint={`de ${fmt(totals.alerts)} alertas`} icon="work" />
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
                  { id: 'l', header: 'R$ em risco/mês', align: 'right', cell: (f) => (f.loss ? money(f.loss) : '—') },
                ],
              }}
            />
            <Card title="Maior R$ em risco" subtitle="Poços com mais petróleo deixado de produzir (vazão abaixo da curva e horas paradas)" icon="trend" reveal={false}>
              <BarList items={top.map((r) => ({ key: r.wellId, label: r.wellId, value: r.loss, display: moneyShort(r.loss), detail: `${r.field} · ${r.status}`, highlight: r.status === 'Investigar' }))} />
            </Card>
          </Grid>
        </>
      )}
    </MainScreenTemplate>
  )
}
