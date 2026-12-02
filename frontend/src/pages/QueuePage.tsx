import { ExportButton } from '../components/ExportButton'
import { QueuePanel } from '../components/QueuePanel'
import { ReportButton } from '../components/ReportButton'
import { Kpi, KpiStrip } from '../components/cards'
import { MainScreenTemplate, NoDataState } from '../components/screen'
import { WellDetail } from '../components/WellDetail'
import { bbl, fmt, monthLabel, moneyShort } from '../domain/format'
import { paramText } from '../domain/parameters'
import { useRuma } from '../state/useRuma'
import styled from 'styled-components'

/** Duas colunas que ocupam o resto da tela; cada uma rola por dentro. */
const Columns = styled.div`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.7fr) minmax(360px, 1fr);
  gap: 16px;
  > * { min-height: 0; }
  @media (max-width: 960px) { grid-template-columns: 1fr; }
`

export function QueuePage() {
  const { hasData, status, error, summary, reload, loadedAt, settings, period, parameters } = useRuma()
  const totals = summary?.totals

  return (
    <MainScreenTemplate
      fit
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
          <KpiStrip>
            <Kpi
              label="R$ em risco por mês"
              value={moneyShort(totals.loss)}
              tone="danger"
              icon="trend"
              info={<>Petróleo que deixou de ser produzido no mês (vazão abaixo do esperado e horas paradas além do normal), em reais{parameters ? `, a ${paramText(parameters, 'barrelPrice')}` : ''}.</>}
            />
            <Kpi label="Para investigar" tone="amber" icon="alert" value={fmt(totals.byStatus.Investigar)} unit="poços" hint={`${fmt(totals.byStatus.Observar)} em observação`} />
            <Kpi label="Petróleo" tone="primary" icon="oil" value={bbl(totals.petroleum, 0)} unit="bbl/d" />
            <Kpi label="Poços monitorados" tone="blue" icon="well" value={fmt(totals.wells)} hint={`${fmt(totals.producing)} produzindo`} />
          </KpiStrip>
          <Columns>
            <QueuePanel pageSize={20} fill />
            <WellDetail />
          </Columns>
        </>
      )}
    </MainScreenTemplate>
  )
}
