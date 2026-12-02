import type { IconName } from './Icon'

export interface ViewDef {
  path: string
  title: string
  icon: IconName
  section?: string
}

export const VIEWS: ViewDef[] = [
  { path: '/fila', title: 'Fila de investigação', icon: 'queue', section: 'Operação' },
  { path: '/pocos', title: 'Poços', icon: 'well' },
  { path: '/vizinhos', title: 'Poços parecidos', icon: 'peers' },
  { path: '/intervencoes', title: 'Intervenções', icon: 'work' },
  { path: '/mapa', title: 'Mapa do risco', icon: 'map', section: 'Inteligência' },
  { path: '/radar', title: 'Radar do próximo mês', icon: 'radar' },
  { path: '/relatorios', title: 'Relatórios', icon: 'report', section: 'Análise' },
  { path: '/dados', title: 'Dados e fontes', icon: 'data' },
  { path: '/parametros', title: 'Parâmetros', icon: 'sliders' },
]
