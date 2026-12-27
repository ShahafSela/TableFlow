import type { ReactNode } from 'react'
import type { AppServices } from '../services/interfaces'
import { ServicesContext } from './servicesContextValue'

export function ServicesProvider({
  services,
  children,
}: {
  services: AppServices
  children: ReactNode
}) {
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>
}
