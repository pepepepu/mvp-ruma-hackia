import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { ToastProvider } from './components/toast'
import { RumaProvider } from './state/RumaContext'
import '@fontsource-variable/plus-jakarta-sans'
import './styles/global.css'
import { GlobalTheme } from './theme/GlobalTheme'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GlobalTheme />
    <BrowserRouter>
      <ToastProvider>
        <RumaProvider>
          <App />
        </RumaProvider>
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
)
