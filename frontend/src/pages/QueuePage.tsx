import { ExportButton } from '../components/ExportButton'
import { QueuePanel } from '../components/QueuePanel'
import { ReportButton } from '../components/ReportButton'
import { StatCard, StatGrid } from '../components/cards'
import { MainScreenTemplate, NoDataState } from '../components/screen'
import { WellDetail } from '../components/WellDetail'
import { BARREL_BRL } from '../domain/analysis'
import { bbl, fmt, monthLabel, moneyShort, share } from '../domain/format'
import { useRuma } from '../state/useRuma'

export function QueuePage() {
  const { hasData, status, error, summary, reload, loadedAt, settings, period } = useRuma()
  const totals = summary?.totals

  return (
    <MainScreenTemplate
      variant="hero"
      eyebrow="Inteligência de produção"
      icon="layers"
      title="Fila de investigação"
      subtitle={period ? `${settings.operator}${settings.field ? ' · ' + settings.field : ''} · ${monthLabel(period)}` : 'Nenhum dado no servidor'}
      actions={!!totals?.wells && (
        <>
          <ExportButton />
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
            <StatCard label="Poços monitorados" value={fmt(totals.wells)} hint={`${fmt(totals.producing)} produzindo no mês`} icon="well" />
            <StatCard
              label="Para investigar"
              value={fmt(totals.byStatus.Investigar)}
              hint={`${moneyShort(totals.investigateLoss)} em perda/mês · ${fmt(totals.byStatus.Observar)} em observação`}
              icon="alert"
              tone="amber"
            />
            <StatCard label="Petróleo no mês" value={bbl(totals.petroleum, 0)} hint={`bbl/dia · BSW ${share(totals.bsw)}`} icon="oil" />
            <StatCard label="Perda estimada" value={moneyShort(totals.loss)} hint={`Por mês, a R$ ${BARREL_BRL}/bbl`} icon="trend" />
          </StatGrid>
          <div className="columns" data-reveal>
            <QueuePanel />
            <WellDetail />
          </div>
        </>
      )}
    </MainScreenTemplate>
  )
}
