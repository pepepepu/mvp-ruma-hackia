import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ApiError, errorMessage, isAbort } from './client'

export interface ApiData<T> {
  data: T | undefined
  error: string | null
  /** true na primeira carga e a cada nova busca. Os dados anteriores continuam disponíveis enquanto isso. */
  loading: boolean
  /** true quando o erro é de rede (backend fora do ar). */
  offline: boolean
}

/**
 * Busca dados da API e refaz a busca quando alguma dependência muda.
 * - Cancela a requisição anterior (AbortController), então uma resposta atrasada nunca sobrescreve a mais nova.
 * - Mantém os dados anteriores durante a nova busca, para a paginação não piscar.
 * - `load` nulo = nada para buscar (ex.: nenhum poço selecionado).
 */
export function useApiData<T>(load: ((signal: AbortSignal) => Promise<T>) | null, deps: readonly (string | number | boolean | null | undefined)[]): ApiData<T> {
  // `load` é recriada a cada render; quem decide quando buscar de novo são as dependências (`key`).
  const loadRef = useRef(load)
  useLayoutEffect(() => {
    loadRef.current = load
  })
  const key = load ? JSON.stringify(deps) : null
  const [state, setState] = useState<{ key: string | null; data: T | undefined; error: string | null; offline: boolean }>({
    key: null,
    data: undefined,
    error: null,
    offline: false,
  })

  useEffect(() => {
    if (key === null || !loadRef.current) return
    const ctrl = new AbortController()
    loadRef.current(ctrl.signal).then(
      (data) => {
        if (!ctrl.signal.aborted) setState({ key, data, error: null, offline: false })
      },
      (err: unknown) => {
        if (ctrl.signal.aborted || isAbort(err)) return
        setState((s) => ({ ...s, key, error: errorMessage(err), offline: err instanceof ApiError && err.code === 'NETWORK' }))
      },
    )
    return () => ctrl.abort()
  }, [key])

  // A resposta guardada é "fresca" se veio da busca atual; senão, uma nova busca está em andamento.
  const fresh = key !== null && state.key === key
  return {
    data: key === null ? undefined : state.data,
    error: fresh ? state.error : null,
    loading: key !== null && !fresh,
    offline: fresh && state.offline,
  }
}

/** Valor que só muda depois de `ms` sem alterações (para a busca não disparar a cada tecla). */
export function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return debounced
}

/**
 * Página atual que volta para 1 sempre que `resetKey` muda (filtros, busca, operadora).
 * Se a resposta da página atual vier vazia (ex.: o último poço da página saiu do filtro depois de uma decisão),
 * use `clampPage` para voltar à última página que existe.
 */
export function usePage(resetKey: string): [number, (page: number) => void] {
  const [state, setState] = useState({ key: resetKey, page: 1 })
  const page = state.key === resetKey ? state.page : 1
  const setPage = useCallback(
    (p: number) => setState((s) => (s.key === resetKey && s.page === p ? s : { key: resetKey, page: p })),
    [resetKey],
  )
  return [page, setPage]
}

/** Volta para a última página existente quando a página pedida veio vazia. */
export function useClampPage(meta: { page: number; totalPages: number } | undefined, empty: boolean, page: number, setPage: (p: number) => void) {
  useEffect(() => {
    if (meta && empty && meta.page === page && page > 1 && meta.totalPages < page) setPage(Math.max(1, meta.totalPages))
  }, [meta, empty, page, setPage])
}
