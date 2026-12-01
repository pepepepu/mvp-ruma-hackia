import { useState, type ReactNode } from 'react'
import styled from 'styled-components'
import { theme as t } from '../../theme/tokens'
import { Icon } from '../Icon'
import { CardMessage } from './Card'

export interface Column<T> {
  id: string
  header: ReactNode
  cell: (row: T, index: number) => ReactNode
  align?: 'left' | 'right' | 'center'
  muted?: boolean
}

export interface DataTableProps<T> {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  selectedKey?: string
  pageSize?: number
  emptyMessage?: ReactNode
  noun?: string
  resetKey?: string
}

const Table = styled.table`
  tbody tr { transition: background 0.15s ease; }
  tbody tr.clickable { cursor: pointer; }
  tbody tr.clickable:hover { background: var(--c-row-hover); }
  td.muted { color: ${t.color.muted}; }
`
const Pager = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 18px;
  border-top: 1px solid ${t.color.borderSoft};
  font-size: 12.5px;
  color: ${t.color.muted};
  .nav { display: flex; gap: 6px; }
  button { display: grid; place-items: center; width: 34px; height: 34px; padding: 0; border-radius: 10px; }
`
export function DataTable<T>({ columns, rows, rowKey, onRowClick, selectedKey, pageSize, emptyMessage = 'Nenhum registro.', noun = 'registros', resetKey = '' }: DataTableProps<T>) {
  const [state, setState] = useState({ key: resetKey, page: 0 })
  const page = state.key === resetKey ? state.page : 0
  const setPage = (n: number) => setState({ key: resetKey, page: n })
  const size = pageSize ?? Math.max(rows.length, 1)
  const max = Math.max(0, Math.ceil(rows.length / size) - 1)
  const p = Math.min(page, max)
  const visible = rows.slice(p * size, (p + 1) * size)

  return (
    <>
      <div className="tablewrap">
        <Table>
          <thead>
            <tr>{columns.map((c) => <th key={c.id} style={{ textAlign: c.align }}>{c.header}</th>)}</tr>
          </thead>
          <tbody>
            {visible.map((row, i) => {
              const key = rowKey(row)
              return (
                <tr
                  key={key}
                  className={(onRowClick ? 'clickable ' : '') + (selectedKey === key ? 'selected' : '')}
                  onClick={onRowClick && (() => onRowClick(row))}
                >
                  {columns.map((c) => (
                    <td key={c.id} className={c.muted ? 'muted' : undefined} style={{ textAlign: c.align }}>
                      {c.cell(row, p * size + i)}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </Table>
      </div>
      {!rows.length && <CardMessage>{emptyMessage}</CardMessage>}
      {pageSize && (
        <Pager>
          <span>{rows.length ? `${p * size + 1}–${Math.min(rows.length, (p + 1) * size)}` : '0'} de {rows.length} {noun}</span>
          <div className="nav">
            <button type="button" aria-label="Página anterior" disabled={p === 0} onClick={() => setPage(p - 1)}><Icon name="prev" size={16} className="" /></button>
            <button type="button" aria-label="Próxima página" disabled={p >= max} onClick={() => setPage(p + 1)}><Icon name="next" size={16} className="" /></button>
          </div>
        </Pager>
      )}
    </>
  )
}
