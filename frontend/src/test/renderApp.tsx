import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthProvider } from '../app/AuthProvider'
import { AppRouter } from '../app/router'
import { ServicesProvider } from '../app/ServicesContext'
import { resolveRuntimeConfig } from '../services/config'
import { createServices } from '../services/createServices'

export function renderApp(path = '/') {
  const services = createServices(resolveRuntimeConfig({}))
  return render(
    <ServicesProvider services={services}>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppRouter />
        </MemoryRouter>
      </AuthProvider>
    </ServicesProvider>,
  )
}
