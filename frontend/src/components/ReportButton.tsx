import { useState } from 'react'
import { bbl, fmt, money, monthLabel } from '../domain/format'
import { paramText } from '../domain/parameters'
import { useRuma } from '../state/useRuma'
import { Button, Modal, type ButtonVariant } from './ui'

/** Relatório mensal para o gestor: resumo, maiores perdas e a regra do R$ em risco. Imprime ou vira PDF. */
export function ReportButton({ variant = 'solid' }: { variant?: ButtonVariant }) {
  const [open, setOpen] = useState(false)
  const { summary, settings, parameters } = useRuma()
  if (!summary?.period) return null
  const { totals, topLosses } = summary
  return (
    <>
      <Button icon="report" variant={variant} onClick={() => setOpen(true)}>Gerar relatório</Button>
      <Modal open={open} eyebrow={`${settings.operator}${settings.field ? ' · ' + settings.field : ''} · ${monthLabel(summary.period)} · Produção por Poço (ANP)`} title="Relatório mensal" width={760} onClose={() => setOpen(false)}>
        <p>
          {fmt(totals.wells)} poços monitorados · {bbl(totals.petroleum, 0)} bbl/dia de petróleo · {fmt(totals.byStatus.Investigar)} para investigar ·{' '}
          <b>{money(totals.loss)} em risco por mês</b>.
        </p>
        <h3>Maior R$ em risco</h3>
        <table>
          <tbody>
            <tr><th>Poço</th><th>Campo</th><th>Petróleo</th><th>R$ em risco/mês</th><th>Situação</th></tr>
            {topLosses.map((w) => (
              <tr key={w.wellId}><td><b>{w.wellId}</b></td><td>{w.field}</td><td>{bbl(w.petroleum)}</td><td>{money(w.loss)}</td><td>{w.status}</td></tr>
            ))}
          </tbody>
        </table>
        {parameters && (
          <p style={{ fontSize: 12.5 }}>
            R$ em risco a {paramText(parameters, 'barrelPrice')} e {paramText(parameters, 'lossDays')} por mês: vazão por dia produzido abaixo da curva de declínio, mais as horas paradas além do normal dos poços parecidos. {parameters.values.barrelPriceNote}
          </p>
        )}
        <Button icon="print" variant="solid" onClick={() => window.print()}>Imprimir ou salvar PDF</Button>
      </Modal>
    </>
  )
}
