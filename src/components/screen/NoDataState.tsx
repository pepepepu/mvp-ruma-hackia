import { useNavigate } from 'react-router-dom'
import { ANP_CDP_URL } from '../../domain/anp'
import { ActionButton } from './ActionButton'
import { EmptyState } from './ScreenState'

export function NoDataState() {
  const navigate = useNavigate()
  return (
    <EmptyState
      icon="data"
      title="Nenhuma base de produção importada"
      description="Exporte a Produção por Poço (ambiente Terra) na consulta pública da ANP e importe o CSV aqui. Com vários meses, a fila também compara cada poço com o esperado."
      actions={
        <>
          <ActionButton variant="primary" icon="upload" onClick={() => navigate('/dados')}>Importar dados</ActionButton>
          <ActionButton icon="external" onClick={() => window.open(ANP_CDP_URL, '_blank', 'noopener')}>
            Abrir consulta da ANP
          </ActionButton>
        </>
      }
    />
  )
}
