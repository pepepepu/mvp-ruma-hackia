import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { InterventionsPage } from './pages/InterventionsPage'
import { NeighborsPage } from './pages/NeighborsPage'
import { ParametersPage } from './pages/ParametersPage'
import { QueuePage } from './pages/QueuePage'
import { ReportsPage } from './pages/ReportsPage'
import { SourcesPage } from './pages/SourcesPage'
import { WellsPage } from './pages/WellsPage'

const MapPage = lazy(() => import('./pages/MapPage'))
const IdlePage = lazy(() => import('./pages/IdlePage'))

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/fila" element={<QueuePage />} />
        <Route path="/pocos" element={<WellsPage />} />
        <Route path="/vizinhos" element={<NeighborsPage />} />
        <Route path="/intervencoes" element={<InterventionsPage />} />
        <Route path="/mapa" element={<Suspense fallback={null}><MapPage /></Suspense>} />
        <Route path="/parados" element={<Suspense fallback={null}><IdlePage /></Suspense>} />
        <Route path="/relatorios" element={<ReportsPage />} />
        <Route path="/dados" element={<SourcesPage />} />
        <Route path="/parametros" element={<ParametersPage />} />
        <Route path="*" element={<Navigate to="/fila" replace />} />
      </Route>
    </Routes>
  )
}
