import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { expect, it, vi } from 'vitest'
import { ServicesProvider } from '../../app/ServicesContext'
import { addDays, todayIso } from '../../lib/dates'
import { resolveRuntimeConfig } from '../../services/config'
import { createServices } from '../../services/createServices'
import { useDayAvailability } from './useDayAvailability'

it('never asks the API about a time that already passed', async () => {
  const services = createServices(resolveRuntimeConfig({}))
  const getAvailability = vi.spyOn(services.availability, 'getAvailability')
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ServicesProvider services={services}>{children}</ServicesProvider>
  )

  const yesterday = addDays(todayIso(), -1)
  const slots = ['18:00', '19:30']
  const { result } = renderHook(() => useDayAvailability(yesterday, 2, slots), { wrapper })

  await waitFor(() => expect(result.current.ready).toBe(true))
  expect(getAvailability).not.toHaveBeenCalled()
  expect(result.current.open).toEqual({ '18:00': false, '19:30': false })
})
