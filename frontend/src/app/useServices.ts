import { useContext } from 'react'
import { ServicesContext } from './servicesContextValue'
import type { AppServices } from '../services/interfaces'

export function useServices(): AppServices {
  const services = useContext(ServicesContext)
  if (!services) {
    throw new Error('useServices must be used within ServicesProvider')
  }
  return services
}
