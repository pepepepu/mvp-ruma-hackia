import type { IconName } from './Icon'

export interface ViewDef {
  path: string
  title: string
  /** Rótulo curto da navegação do topo. */
  short: string
  icon: IconName
  /** Fica no menu de ajustes, não na navegação principal. */
  settings?: boolean
}

export const VIEWS: ViewDef[] = [
  { path: '/fila', title: 'Fila de investigação', short: 'Fila', icon: 'queue' },
  { path: '/pocos', title: 'Poços', short: 'Poços', icon: 'well' },
  { path: '/vizinhos', title: 'Poços parecidos', short: 'Parecidos', icon: 'peers' },
  { path: '/intervencoes', title: 'Intervenções', short: 'Intervenções', icon: 'work' },
  { path: '/mapa', title: 'Mapa do risco', short: 'Mapa', icon: 'map' },
  { path: '/parados', title: 'Poços parados', short: 'Parados', icon: 'power' },
  { path: '/relatorios', title: 'Relatórios', short: 'Relatórios', icon: 'report' },
  { path: '/dados', title: 'Dados e fontes', short: 'Dados', icon: 'data', settings: true },
  { path: '/parametros', title: 'Parâmetros da fila', short: 'Parâmetros', icon: 'sliders', settings: true },
]
