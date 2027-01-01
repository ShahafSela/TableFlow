import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { expect, it, vi } from 'vitest'
import { ServicesProvider } from '../../app/ServicesContext'
import { addDays, todayIso } from '../../lib/dates'
import { resolveRuntimeConfig } from '../../services/config'
import { createServices } from '../../services/createServices'
import { useDayAvailability } from './useDayAvailability'

function setup() {
  const services = createServices(resolveRuntimeConfig({}))
  const getOpenTimes = vi.spyOn(services.availability, 'getOpenTimes')
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ServicesProvider services={services}>{children}</ServicesProvider>
  )
  return { getOpenTimes, wrapper }
}

it('never asks the API about a day that already passed', async () => {
  const { getOpenTimes, wrapper } = setup()
  const yesterday = addDays(todayIso(), -1)
  const slots = ['18:00', '19:30']
  const { result } = renderHook(() => useDayAvailability(yesterday, 2, slots), { wrapper })

  await waitFor(() => expect(result.current.ready).toBe(true))
  expect(getOpenTimes).not.toHaveBeenCalled()
  expect(result.current.open).toEqual({ '18:00': false, '19:30': false })
})

it('loads the whole day with a single request', async () => {
  const { getOpenTimes, wrapper } = setup()
  getOpenTimes.mockResolvedValue(['18:15'])
  const slots = ['18:00', '18:15', '18:30']
  const { result } = renderHook(() => useDayAvailability(addDays(todayIso(), 2), 2, slots), { wrapper })

  await waitFor(() => expect(result.current.ready).toBe(true))
  expect(getOpenTimes).toHaveBeenCalledTimes(1)
  expect(result.current.open).toEqual({ '18:00': false, '18:15': true, '18:30': false })
})
