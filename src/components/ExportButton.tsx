import { queueCSV, saveFile } from '../domain/export'
import { useLoadedRuma } from '../state/useRuma'
import { ActionButton } from './screen'
import { useToast } from './toast'

export function ExportButton({ label = 'Exportar CSV' }: { label?: string }) {
  const { ranked, decisions, period, settings } = useLoadedRuma()
  const toast = useToast()
  const slug = (settings.operator + (settings.field ? '-' + settings.field : '')).normalize('NFKD').replace(/[^\w]+/g, '-').toLowerCase()
  return (
    <ActionButton
      icon="export"
      onClick={() => {
        saveFile(`ruma-fila-${slug}-${period}.csv`, queueCSV(ranked, decisions))
        toast.success('Fila exportada', `${ranked.length} poços no formato da ANP, com as colunas do Ruma no final.`)
      }}
    >
      {label}
    </ActionButton>
  )
}
