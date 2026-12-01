import { Card, type CardProps } from './Card'
import { DataTable, type DataTableProps } from './DataTable'

export function TableCard<T>({ table, ...card }: Omit<CardProps, 'children' | 'padding'> & { table: DataTableProps<T> }) {
  return (
    <Card {...card} padding="none">
      <DataTable {...table} />
    </Card>
  )
}
