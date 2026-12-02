import { useState } from 'react'
import { paramText } from '../domain/parameters'
import { bbl, fmt, money, monthLabel } from '../domain/format'
import { useRuma } from '../state/useRuma'
import { Modal } from './Modal'
import { ActionButton } from './screen'

export function ReportButton() {
  const [open, setOpen] = useState(false)
  const { summary, settings, parameters } = useRuma()
  if (!summary?.period) return null
  const { totals, topLosses } = summary
  return (
    <>
      <ActionButton icon="report" variant="primary" onClick={() => setOpen(true)}>Gerar relatório</ActionButton>
      <Modal open={open} title="Relatório mensal" width={720} onClose={() => setOpen(false)}>
        <p>{settings.operator}{settings.field ? ' · ' + settings.field : ''} · {monthLabel(summary.period)} · Produção por Poço (ANP)</p>
        <p>
          {fmt(totals.wells)} poços monitorados · {bbl(totals.petroleum, 0)} bbl/dia de petróleo · {fmt(totals.byStatus.Investigar)} para investigar ·{' '}
          {money(totals.loss)} em risco por mês.
        </p>
        <h3>Maior R$ em risco</h3>
        <table>
          <tbody>
            <tr><th>Poço</th><th>Campo</th><th>Petróleo</th><th>R$ em risco/mês</th><th>Situação</th></tr>
            {topLosses.map((w) => (
              <tr key={w.wellId}><td>{w.wellId}</td><td>{w.field}</td><td>{bbl(w.petroleum)}</td><td>{money(w.loss)}</td><td>{w.status}</td></tr>
            ))}
          </tbody>
        </table>
        {parameters && (
          <p className="muted">
            R$ em risco a {paramText(parameters, 'barrelPrice')} e {paramText(parameters, 'lossDays')} por mês: vazão por dia produzido abaixo da curva de declínio, mais as horas paradas além do normal dos poços parecidos. {parameters.values.barrelPriceNote}
          </p>
        )}
        <ActionButton icon="print" variant="primary" onClick={() => window.print()}>Imprimir ou salvar PDF</ActionButton>
      </Modal>
    </>
  )
}
