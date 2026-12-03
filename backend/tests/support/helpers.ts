import type { AddressInfo } from 'node:net'
import { createApp, type AppOptions } from '../../src/app.ts'
import { openDatabase, type Database } from '../../src/database/connection.ts'
import { silentLogger } from '../../src/shared/logger.ts'

export const HEADER =
  'Estado;Bacia;Nome Poço ANP;Nome Poço Operador;Campo;Operador;Número do Contrato;Período;Óleo (bbl/dia);Condensado (bbl/dia);Petróleo (bbl/dia);Gás Natural (Mm³/dia) Assoc;Gás Natural (Mm³/dia) N Assoc;Gás Natural (Mm³/dia) Total;Volume Gás Royalties (m³/mês);Água (bbl/dia);Instalação Destino;Tipo Instalação;Tempo de Produção (hs por mês);Período da Carga;Corrente;Grau API;Data de atualização'

export interface Line {
  well: string
  period: string // AAAA/MM, como a ANP exporta
  oil: string
  water?: string
  hours?: string
  field?: string
  operator?: string
  basin?: string
  state?: string
}

/** Monta um CSV no formato da ANP e devolve os bytes em Latin-1, como o arquivo real. */
export function anpCsv(lines: Line[]): Uint8Array {
  const body = lines.map((l) =>
    [
      l.state ?? 'Bahia', l.basin ?? 'Recôncavo', l.well, l.well, l.field ?? 'CAMPO A', l.operator ?? 'Operadora X', '123', l.period,
      l.oil, '0', l.oil, ',5', '0', ',5', '10', l.water ?? '0', 'Estação', 'INSTALACAO', l.hours ?? '720', '2020/01', 'Corrente', '30,5', '01/12/2026',
    ].join(';'),
  )
  return Buffer.from([HEADER, ...body].join('\r\n'), 'latin1')
}

export function memoryDb(): Database {
  return openDatabase(':memory:')
}

export interface TestResponse {
  status: number
  body: any
  headers: Headers
}

/** Sobe o app numa porta livre e devolve funções para chamar a API. */
export async function startApp(db: Database, options: Omit<AppOptions, 'db'> = {}) {
  const server = createApp({ db, logger: silentLogger, ...options }).listen(0)
  await new Promise<void>((resolve) => server.once('listening', () => resolve()))
  const { port } = server.address() as AddressInfo

  async function request(method: string, path: string, init: { json?: unknown; raw?: Uint8Array } = {}): Promise<TestResponse> {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: init.json !== undefined ? { 'content-type': 'application/json' } : init.raw ? { 'content-type': 'text/csv' } : {},
      body: init.json !== undefined ? JSON.stringify(init.json) : init.raw,
    })
    const type = res.headers.get('content-type') ?? ''
    const text = await res.text()
    return { status: res.status, body: type.includes('json') && text ? JSON.parse(text) : text, headers: res.headers }
  }

  return {
    request,
    port,
    get: (path: string) => request('GET', path),
    post: (path: string, json: unknown) => request('POST', path, { json }),
    put: (path: string, json: unknown) => request('PUT', path, { json }),
    del: (path: string) => request('DELETE', path),
    upload: (path: string, raw: Uint8Array) => request('POST', path, { raw }),
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  }
}
