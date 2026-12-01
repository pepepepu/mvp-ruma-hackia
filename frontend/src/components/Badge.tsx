import type { Status } from '../domain/types'

export function Badge({ status }: { status: Status }) {
  const tone = status === 'Investigar' ? 'amber' : status === 'Observar' ? 'teal' : ''
  return <span className={'pill ' + tone}>{status}</span>
}
