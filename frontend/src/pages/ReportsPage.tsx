import { Card, Kpi, KpiStrip, TableCard, WellCell } from '../components/cards'
import { ExportButton } from '../components/ExportButton'
import { ReportButton } from '../components/ReportButton'
import { MainScreenTemplate, NoDataState, ScrollColumn, Split } from '../components/screen'
import { BarList } from '../components/viz'
import { bbl, fmt, monthLabel, moneyShort, share } from '../domain/format'
import { useRuma } from '../state/useRuma'

/** Fechamento do mês. Tudo vem do resumo da fila (GET /api/v1/queue/summary), já carregado no estado global. */
export function ReportsPage() {
  const { hasData, status, error, summary, reload, loadedAt, period, settings } = useRuma()
  const totals = summary?.totals
  const fields = summary?.fields ?? []
  const top = (summary?.topLosses ?? []).slice(0, 8)

  return (
    <MainScreenTemplate
      fit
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
          <KpiStrip>
            <Kpi label="R$ em risco por mês" value={moneyShort(totals.loss)} tone="danger" icon="trend" />
            <Kpi label="Petróleo" tone="primary" icon="oil" value={bbl(totals.petroleum, 0)} unit="bbl/d" />
            <Kpi label="Água" tone="blue" icon="water" value={bbl(totals.water, 0)} unit="bbl/d" hint={`BSW ${share(totals.bsw)}`} />
            <Kpi label="Decisões" tone="violet" icon="work" value={fmt(totals.decided)} hint={`de ${fmt(totals.alerts)} alertas`} />
          </KpiStrip>
          <Split $cols="minmax(0, 2fr) minmax(290px, 1fr)">
            <TableCard
              fill
              title="Resumo por campo"
              table={{
                rows: fields,
                rowKey: (f) => f.field,
                noun: 'campos',
                pageSize: 20,
                columns: [
                  { id: 'f', header: 'Campo', cell: (f) => <WellCell><b>{f.field}</b></WellCell> },
                  { id: 'w', header: 'Poços', align: 'right', cell: (f) => `${fmt(f.producing)}/${fmt(f.wells)}`, muted: true },
                  { id: 'o', header: 'Petróleo', align: 'right', cell: (f) => bbl(f.petroleum, 0) },
                  { id: 'b', header: 'BSW', align: 'right', cell: (f) => share(f.bsw) },
                  { id: 'u', header: 'Operação', align: 'right', cell: (f) => share(f.uptime) },
                  { id: 'i', header: 'Investigar', align: 'right', cell: (f) => (f.investigate ? <b style={{ color: 'var(--c-amber)' }}>{f.investigate}</b> : '—') },
                  { id: 'l', header: 'R$ em risco', align: 'right', cell: (f) => (f.loss ? <b>{moneyShort(f.loss)}</b> : '—') },
                ],
              }}
            />
            <ScrollColumn>
            <Card title="Maior R$ em risco" info="Poços com mais petróleo deixado de produzir: vazão abaixo da curva e horas paradas.">
              <BarList items={top.map((r) => ({ key: r.wellId, label: r.wellId, value: r.loss, display: moneyShort(r.loss), detail: `${r.field} · ${r.status}`, highlight: r.status === 'Investigar' }))} />
            </Card>
            </ScrollColumn>
          </Split>
        </>
      )}
    </MainScreenTemplate>
  )
}
