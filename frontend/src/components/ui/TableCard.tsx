import { Card, type CardProps } from './Card'
import { DataTable, type DataTableProps } from './DataTable'

/** Card com tabela: o card não tem padding, a tabela alinha pelo --pad do card. */
export function TableCard<T>({ table, ...card }: Omit<CardProps, 'children' | 'padding'> & { table: DataTableProps<T> }) {
  return (
    <Card {...card} padding="none">
      <DataTable {...table} />
    </Card>
  )
}
