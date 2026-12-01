import { useNavigate } from 'react-router-dom'
import { ANP_CDP_URL } from '../../domain/anp'
import { ActionButton } from './ActionButton'
import { EmptyState } from './ScreenState'

export function NoDataState() {
  const navigate = useNavigate()
  return (
    <EmptyState
      icon="data"
      title="O servidor ainda não tem dados de produção"
      description="Exporte a Produção por Poço (ambiente Terra) na consulta pública da ANP e importe o CSV em Dados e fontes. O arquivo vai para o servidor do Ruma e fica disponível para toda a equipe. Com vários meses, a fila também compara cada poço com o esperado."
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
