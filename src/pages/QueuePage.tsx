import { ExportButton } from '../components/ExportButton'
import { QueuePanel } from '../components/QueuePanel'
import { ReportButton } from '../components/ReportButton'
import { StatCard, StatGrid } from '../components/cards'
import { MainScreenTemplate, NoDataState } from '../components/screen'
import { WellDetail } from '../components/WellDetail'
import { statusOf, totalLoss, totalOf } from '../domain/analysis'
import { bbl, fmt, monthLabel, moneyShort, share } from '../domain/format'
import { bswOf } from '../domain/analysis'
import type { Status } from '../domain/types'
import { useRuma } from '../state/useRuma'

export function QueuePage() {
  const { base, status, ranked, decisions, reload, loadedAt, settings, period } = useRuma()
  const by = (s: Status) => ranked.filter((r) => statusOf(r, decisions) === s)
  const investigate = by('Investigar')
  const observe = by('Observar')
  const oil = totalOf(ranked, 'petroleum')
  const water = totalOf(ranked, 'water')
  const producing = ranked.filter((r) => r.petroleum > 0).length

  return (
    <MainScreenTemplate
      variant="hero"
      eyebrow="Inteligência de produção"
      icon="layers"
      title="Fila de investigação"
      subtitle={base && period ? `${settings.operator}${settings.field ? ' · ' + settings.field : ''} · ${monthLabel(period)}` : 'Nenhuma base importada'}
      actions={base && ranked.length > 0 && (
        <>
          <ExportButton />
          <ReportButton />
        </>
      )}
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status === 'loading' ? 'loading' : 'ready'}
      empty={(!base || !ranked.length) && <NoDataState />}
    >
      <StatGrid data-reveal>
        <StatCard label="Poços monitorados" value={fmt(ranked.length)} hint={`${fmt(producing)} produzindo no mês`} icon="well" />
        <StatCard label="Para investigar" value={fmt(investigate.length)} hint={`${moneyShort(totalLoss(investigate))} em perda/mês · ${fmt(observe.length)} em observação`} icon="alert" tone="amber" />
        <StatCard label="Petróleo no mês" value={bbl(oil, 0)} hint={`bbl/dia · BSW ${share(bswOf(oil, water))}`} icon="oil" />
        <StatCard label="Perda estimada" value={moneyShort(totalLoss(ranked))} hint="Por mês, a R$ 517/bbl" icon="trend" />
      </StatGrid>
      <div className="columns" data-reveal>
        <QueuePanel />
        <WellDetail />
      </div>
    </MainScreenTemplate>
  )
}
