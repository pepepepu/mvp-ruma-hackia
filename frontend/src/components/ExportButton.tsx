import { useState } from 'react'
import { errorMessage } from '../api/client'
import { exportQueueUrl } from '../api/ruma'
import { useRuma } from '../state/useRuma'
import { ActionButton } from './screen'
import { useToast } from './toast'

/** Baixa a fila completa em CSV, gerada pelo servidor (GET /api/v1/queue/export.csv). */
export function ExportButton({ label = 'Exportar CSV' }: { label?: string }) {
  const { settings, summary } = useRuma()
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  const download = async () => {
    setBusy(true)
    try {
      const res = await fetch(exportQueueUrl(settings))
      if (!res.ok) throw new Error(`O servidor respondeu ${res.status}.`)
      const name = /filename="?([^";]+)"?/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'ruma-fila.csv'
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = name
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      toast.success('Fila exportada', `${summary?.totals.wells ?? 0} poços no formato da ANP, com as colunas do Ruma no final.`)
    } catch (err) {
      toast.error('Não foi possível exportar a fila', errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <ActionButton icon="export" onClick={download} disabled={busy}>
      {busy ? 'Exportando…' : label}
    </ActionButton>
  )
}
