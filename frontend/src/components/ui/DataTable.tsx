import { useRef, useState, type ReactNode } from 'react'
import styled from 'styled-components'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { numeric, t } from '../../theme/tokens'
import { Icon } from '../Icon'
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
  padding: 0 calc(var(--pad, 24px) - 10px);
`
const Table = styled.table<{ $loading: boolean }>`
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 13.5px;
  ${numeric}
  opacity: ${(p) => (p.$loading ? 0.55 : 1)};
  transition: opacity 0.25s ease;
  th {
    position: sticky;
    top: 0;
    z-index: 1;
    height: 40px;
    padding: 0 10px;
    background: ${t.c.surface};
    border-bottom: 1px solid ${t.c.line};
    font-size: 12px;
    font-weight: 500;
    color: ${t.c.muted};
    white-space: nowrap;
    vertical-align: middle;
  }
  td {
    height: 60px;
    padding: 6px 10px;
    border-bottom: 1px solid ${t.c.lineSoft};
    color: ${t.c.text};
    white-space: nowrap;
    vertical-align: middle;
    transition: background 0.2s ease;
  }
  tbody tr:last-child td { border-bottom-color: transparent; }
  tbody tr.clickable { cursor: pointer; }
  tbody tr.clickable:hover td { background: ${t.c.canvas}; }
  tbody tr.selected td { background: ${t.c.sunken}; border-bottom-color: transparent; }
  tbody tr td:first-child { border-radius: 16px 0 0 16px; }
  tbody tr td:last-child { border-radius: 0 16px 16px 0; }
  td.muted { color: ${t.c.muted}; }
`
const SortButton = styled.button<{ $active: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  margin: 0 -8px;
  padding: 0 8px;
  border-radius: ${t.radius.pill};
  background: ${(p) => (p.$active ? t.c.ink : 'transparent')};
  color: ${(p) => (p.$active ? t.c.onInk : 'inherit')};
  font: inherit;
  transition: background 0.2s ease, color 0.2s ease;
  &:hover { background: ${(p) => (p.$active ? t.c.ink : t.c.sunken)}; }
  .caret { display: inline-grid; transition: transform 0.25s ease; }
`
const Pager = styled.div`
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 14px var(--pad, 24px) var(--pad, 24px);
  font-size: 13px;
  color: ${t.c.muted};
  b { color: ${t.c.text}; font-weight: 600; }
  .nav { display: flex; gap: 6px; }
  button { display: grid; place-items: center; width: 38px; height: 38px; border-radius: ${t.radius.pill}; background: ${t.c.sunken}; color: ${t.c.text}; transition: background 0.2s ease, color 0.2s ease; }
  button:hover:not(:disabled) { background: ${t.c.ink}; color: ${t.c.onInk}; }
  button:disabled { opacity: 0.35; }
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
      if (items.length) gsap.fromTo(items, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.4, ease: 'power3.out', stagger: 0.022, overwrite: true, clearProps: 'transform' })
    },
    { dependencies: [signature] },
  )

  return (
    <>
      <Scroll ref={scroll}>
        <Table $loading={loading} aria-busy={loading}>
          <thead>
            <tr>{columns.map((c) => <th key={c.id} style={{ textAlign: c.align ?? 'left' }} aria-sort={sort?.value?.id === c.id ? (sort.value.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
              {c.sortable && sort ? (
                <SortButton type="button" $active={sort.value?.id === c.id} onClick={() => sort.onChange(c.id)}>
                  {c.header}
                  <span className="caret" style={{ transform: sort.value?.id === c.id && sort.value.dir === 'asc' ? 'rotate(180deg)' : undefined }}><Icon name="caretDown" size={11} weight="bold" /></span>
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
          <span><b>{count ? `${p * size + 1}–${Math.min(count, (p + 1) * size)}` : '0'}</b> de {count.toLocaleString('pt-BR')} {noun}</span>
          <div className="nav">
            <button type="button" aria-label="Página anterior" disabled={p === 0 || loading} onClick={() => setPage(p - 1)}><Icon name="prev" size={15} weight="bold" /></button>
            <button type="button" aria-label="Próxima página" disabled={p >= max || loading} onClick={() => setPage(p + 1)}><Icon name="next" size={15} weight="bold" /></button>
          </div>
        </Pager>
      )}
    </>
  )
}
