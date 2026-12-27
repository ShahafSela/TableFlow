import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './app/AuthProvider'
import { AppRouter } from './app/router'
import { ServicesProvider } from './app/ServicesContext'
import { resolveRuntimeConfig } from './services/config'
import { createServices } from './services/createServices'
import './styles/global.css'

const services = createServices(resolveRuntimeConfig())

export default function App() {
  return (
    <ServicesProvider services={services}>
      <AuthProvider>
        <BrowserRouter>
          <AppRouter />
        </BrowserRouter>
      </AuthProvider>
    </ServicesProvider>
  )
}
