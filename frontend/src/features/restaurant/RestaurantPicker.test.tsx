// Implements: F-01 (customers can see and switch between every restaurant)
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { ServicesProvider } from '../../app/ServicesContext'
import { RestaurantPicker } from '../../components/RestaurantPicker'
import { resolveRuntimeConfig } from '../../services/config'
import { createServices } from '../../services/createServices'
import { createRestaurantSelection } from '../../services/selection'

const list = [
  { restaurantId: 'BSH', name: 'Haifa' },
  { restaurantId: 'MAIN', name: 'Cafe Lin' },
]

function renderPicker(fallbackId: string) {
  const services = createServices(resolveRuntimeConfig({}))
  services.selection = createRestaurantSelection(fallbackId)
  services.restaurant = { ...services.restaurant, listRestaurants: async () => list }
  render(
    <ServicesProvider services={services}>
      <RestaurantPicker />
    </ServicesProvider>,
  )
  return services.selection
}

describe('RestaurantPicker', () => {
  afterEach(() => localStorage.clear())

  it('offers every restaurant and remembers the choice', async () => {
    const selection = renderPicker('MAIN')

    await userEvent.selectOptions(await screen.findByRole('combobox'), 'Haifa')

    expect(screen.getAllByRole('option')).toHaveLength(2)
    expect(selection.get()).toBe('BSH')
    expect(createRestaurantSelection('MAIN').get()).toBe('BSH')
  })

  it('falls back when the selected restaurant does not exist', async () => {
    const selection = renderPicker('GONE')

    await screen.findByRole('combobox')

    await waitFor(() => expect(selection.get()).toBe('BSH'))
  })
})
