import { useRef, useState, type ReactNode } from 'react'
import styled from 'styled-components'
import { theme as t } from '../../theme/tokens'
import { Icon } from '../Icon'
import { gsap, prefersReducedMotion, useGSAP } from '../screen/motion'
import { CardMessage } from './Card'

export interface Column<T> {
  id: string
  header: ReactNode
  cell: (row: T, index: number) => ReactNode
  align?: 'left' | 'right' | 'center'
  muted?: boolean
  /** Coluna ordenável: o cabeçalho vira botão e chama `sort.onChange`. */
  sortable?: boolean
}

export interface SortState {
  id: string
  dir: 'asc' | 'desc'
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
  /**
   * Paginação no servidor: `rows` já é a página atual, `total` é o total de registros,
   * `page` começa em 1 e `onPageChange` busca outra página. Sem `total`, a tabela pagina `rows` sozinha.
   */
  total?: number
  page?: number
  onPageChange?: (page: number) => void
  /** Esmaece a tabela enquanto uma nova página carrega. */
  loading?: boolean
  /** Ordenação atual (null = ordem original) e quem a troca ao clicar no cabeçalho. */
  sort?: { value: SortState | null; onChange: (id: string) => void }
}

/** Área da tabela: rola por dentro quando o card tem altura limitada; o cabeçalho fica fixo. */
const Scroll = styled.div`
  flex: 1;
  min-height: 0;
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: ${t.color.border} transparent;
`
const Table = styled.table<{ $loading: boolean }>`
  && {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    font-size: 12.5px;
    font-variant-numeric: tabular-nums;
    transition: opacity 0.25s ease;
    opacity: ${(p) => (p.$loading ? 0.7 : 1)};
    transition: opacity 0.2s ease;
  }
  && th {
    height: 36px;
    padding: 0 14px;
    background: ${t.color.surfaceAlt};
    border-block: 1px solid ${t.color.borderSoft};
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: ${t.color.subtle};
    white-space: nowrap;
    vertical-align: middle;
    position: sticky;
    top: 0;
    z-index: 1;
  }
  && td {
    height: 50px;
    padding: 6px 14px;
    border-bottom: 1px solid ${t.color.borderSoft};
    color: ${t.color.text};
    white-space: nowrap;
    vertical-align: middle;
  }
  && th:first-child, && td:first-child { padding-left: 24px; }
  && th:last-child, && td:last-child { padding-right: 24px; }
  && tbody tr:last-child td { border-bottom: 0; }
  tbody tr { transition: background 0.15s ease; }
  tbody tr.clickable { cursor: pointer; }
  tbody tr.clickable:hover { background: ${t.color.rowHover}; }
  && tbody tr.selected { background: ${t.color.rowSelected}; box-shadow: none; }
  && tbody tr.selected td:first-child { box-shadow: inset 3px 0 ${t.color.primary}; }
  && td.muted { color: ${t.color.muted}; }
`
const SortButton = styled.button<{ $active: boolean }>`
  && {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 0;
    border: 0;
    background: none;
    color: ${(p) => (p.$active ? t.color.text : 'inherit')};
    font: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
    cursor: pointer;
  }
  .caret { display: inline-grid; }
  svg { opacity: ${(p) => (p.$active ? 1 : 0.35)}; }
  &&:hover svg { opacity: 1; }
`
const Pager = styled.div`
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 20px;
  border-top: 1px solid ${t.color.borderSoft};
  font-size: 12.5px;
  color: ${t.color.muted};
  .nav { display: flex; gap: 6px; }
  button { display: grid; place-items: center; width: 34px; height: 34px; padding: 0; border-radius: 10px; }
`
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  selectedKey,
  pageSize,
  emptyMessage = 'Nenhum registro.',
  noun = 'registros',
  resetKey = '',
  total,
  page: serverPage,
  onPageChange,
  loading = false,
  sort,
}: DataTableProps<T>) {
  const [state, setState] = useState({ key: resetKey, page: 0 })
  const server = total !== undefined
  const count = server ? total : rows.length
  const localPage = state.key === resetKey ? state.page : 0
  const size = pageSize ?? Math.max(rows.length, 1)
  const max = Math.max(0, Math.ceil(count / size) - 1)
  // Páginas começam em 0 aqui dentro; na API e em `page`, começam em 1.
  const p = Math.min(server ? (serverPage ?? 1) - 1 : localPage, max)
  const setPage = (n: number) => (server ? onPageChange?.(n + 1) : setState({ key: resetKey, page: n }))
  const visible = server ? rows : rows.slice(p * size, (p + 1) * size)
  const scroll = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLTableSectionElement>(null)
  // Troca de página ou de filtro: as linhas novas entram com um fade curto, e a lista volta ao topo.
  const signature = visible.map(rowKey).join('|')
  useGSAP(
    () => {
      scroll.current?.scrollTo({ top: 0 })
      if (prefersReducedMotion() || !body.current) return
      const items = body.current.querySelectorAll('tr')
      if (items.length) gsap.fromTo(items, { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.32, ease: 'power2.out', stagger: 0.018, overwrite: true, clearProps: 'transform' })
    },
    { dependencies: [signature] },
  )

  return (
    <>
      <Scroll ref={scroll}>
        <Table $loading={loading} aria-busy={loading}>
          <thead>
            <tr>{columns.map((c) => <th key={c.id} style={{ textAlign: c.align }} aria-sort={sort?.value?.id === c.id ? (sort.value.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
              {c.sortable && sort ? (
                <SortButton type="button" $active={sort.value?.id === c.id} onClick={() => sort.onChange(c.id)}>
                  {c.header}
                  <span className="caret" style={{ transform: sort.value?.id === c.id && sort.value.dir === 'asc' ? 'rotate(180deg)' : undefined }}><Icon name="caretDown" size={11} className="" /></span>
                </SortButton>
              ) : c.header}
            </th>)}</tr>
          </thead>
          <tbody ref={body}>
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
      </Scroll>
      {!rows.length && !loading && <CardMessage>{emptyMessage}</CardMessage>}
      {pageSize && (
        <Pager>
          <span>{count ? `${p * size + 1}–${Math.min(count, (p + 1) * size)}` : '0'} de {count.toLocaleString('pt-BR')} {noun}</span>
          <div className="nav">
            <button type="button" aria-label="Página anterior" disabled={p === 0 || loading} onClick={() => setPage(p - 1)}><Icon name="prev" size={16} className="" /></button>
            <button type="button" aria-label="Próxima página" disabled={p >= max || loading} onClick={() => setPage(p + 1)}><Icon name="next" size={16} className="" /></button>
          </div>
        </Pager>
      )}
    </>
  )
}
