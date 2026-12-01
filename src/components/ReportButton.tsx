import { useState } from 'react'
import { statusOf, totalLoss, totalOf } from '../domain/analysis'
import { bbl, fmt, money, monthLabel } from '../domain/format'
import { useLoadedRuma } from '../state/useRuma'
import { Modal } from './Modal'
import { ActionButton } from './screen'

export function ReportButton() {
  const [open, setOpen] = useState(false)
  const { ranked, decisions, period, settings } = useLoadedRuma()
  const investigate = ranked.filter((w) => statusOf(w, decisions) === 'Investigar')
  return (
    <>
      <ActionButton icon="report" variant="primary" onClick={() => setOpen(true)}>Gerar relatório</ActionButton>
      <Modal open={open} title="Relatório mensal" onClose={() => setOpen(false)}>
        <p>{settings.operator}{settings.field ? ' · ' + settings.field : ''} · {monthLabel(period)} · Produção por Poço (ANP)</p>
        <p>
          {fmt(ranked.length)} poços monitorados · {bbl(totalOf(ranked, 'petroleum'), 0)} bbl/dia de petróleo · {fmt(investigate.length)} para investigar ·{' '}
          {money(totalLoss(ranked))} em perda mensal estimada.
        </p>
        <h3>Maiores perdas estimadas</h3>
        <table>
          <tbody>
            <tr><th>Poço</th><th>Campo</th><th>Petróleo</th><th>Perda/mês</th><th>Situação</th></tr>
            {ranked.slice(0, 10).map((w) => (
              <tr key={w.id}><td>{w.id}</td><td>{w.well.field}</td><td>{bbl(w.petroleum)}</td><td>{money(w.loss)}</td><td>{statusOf(w, decisions)}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="muted">Perda estimada a R$ 517 por barril, a partir da diferença para o esperado ou do tempo parado acima do normal da bacia.</p>
        <ActionButton icon="print" variant="primary" onClick={() => window.print()}>Imprimir ou salvar PDF</ActionButton>
      </Modal>
    </>
  )
}
