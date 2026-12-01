import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, buildQuery, errorMessage, request } from './client'

const respond = (status: number, body?: unknown) =>
  vi.fn().mockResolvedValue(new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }))

afterEach(() => vi.unstubAllGlobals())

describe('cliente da API', () => {
  it('monta a query string ignorando valores vazios', () => {
    expect(buildQuery({ operator: 'Petrobras', field: '', page: 2, search: undefined, x: null })).toBe('?operator=Petrobras&page=2')
    expect(buildQuery({})).toBe('')
    expect(buildQuery({ field: 'SABIÁ DA MATA' })).toBe('?field=SABI%C3%81+DA+MATA')
  })

  it('devolve o JSON da resposta e undefined para 204', async () => {
    vi.stubGlobal('fetch', respond(200, { ok: 1 }))
    await expect(request('/x')).resolves.toEqual({ ok: 1 })
    vi.stubGlobal('fetch', respond(204))
    await expect(request('/x', { method: 'DELETE' })).resolves.toBeUndefined()
  })

  it('transforma o erro da API em ApiError com a mensagem do servidor', async () => {
    vi.stubGlobal('fetch', respond(409, { error: { code: 'CONFLICT', message: 'Reabra o alerta antes.' } }))
    const err = await request('/x').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 409, code: 'CONFLICT', message: 'Reabra o alerta antes.' })
  })

  it('junta os detalhes de validação na mensagem', async () => {
    vi.stubGlobal('fetch', respond(400, { error: { code: 'VALIDATION_ERROR', message: 'Parâmetros inválidos.', details: [{ param: 'note', message: 'A observação é obrigatória.' }] } }))
    const err = await request('/x').catch((e: unknown) => e)
    expect(errorMessage(err)).toBe('Parâmetros inválidos. A observação é obrigatória.')
  })

  it('avisa que o backend está fora do ar quando a conexão falha', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const err = await request('/x').catch((e: unknown) => e)
    expect(err).toMatchObject({ status: 0, code: 'NETWORK' })
    expect(errorMessage(err)).toMatch(/backend/)
  })
})
