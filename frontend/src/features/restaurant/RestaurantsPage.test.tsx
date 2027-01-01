// Implements: F-01 (restaurant cards lead to the booking page of that restaurant)
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveRuntimeConfig } from '../../services/config'
import { createServices } from '../../services/createServices'
import { renderApp } from '../../test/renderApp'

async function renderHome() {
  const services = createServices(resolveRuntimeConfig({}))
  await services.auth.signIn({ email: 'customer@tableflow.local', password: 'Password1' })
  services.restaurant.listRestaurants = async () => [
    { restaurantId: 'BSH', name: 'Haifa', openHour: '11:00', closeHour: '22:30' },
    { restaurantId: 'NEW', name: 'No extras' },
  ]
  const getRestaurant = vi.spyOn(services.restaurant, 'getRestaurant')
  const getOpenTimes = vi.spyOn(services.availability, 'getOpenTimes')
  renderApp('/', services)
  return { getRestaurant, getOpenTimes }
}

describe('RestaurantsPage', () => {
  beforeEach(() => sessionStorage.clear())
  afterEach(cleanup)

  it('shows a card for every restaurant, with hours when known', async () => {
    await renderHome()
    const cards = within(await screen.findByRole('list')).getAllByRole('link')
    expect(cards.map((card) => card.getAttribute('href'))).toEqual(['/restaurants/BSH', '/restaurants/NEW'])
    expect(cards[0]).toHaveTextContent('11:00–22:30')
    expect(cards[1]).not.toHaveTextContent('פתוח')
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  it('opens the booking page of the clicked restaurant and can go back', async () => {
    const user = userEvent.setup()
    const { getRestaurant, getOpenTimes } = await renderHome()
    await user.click(await screen.findByRole('link', { name: /Haifa/ }))

    expect(await screen.findByRole('heading', { name: 'הזמנת שולחן' })).toBeInTheDocument()
    expect(getRestaurant).toHaveBeenCalledWith('BSH')
    await vi.waitFor(() => expect(getOpenTimes).toHaveBeenCalledWith(expect.objectContaining({ restaurantId: 'BSH' })))

    await user.click(screen.getByRole('link', { name: 'כל המסעדות' }))
    expect(await screen.findByRole('link', { name: /Haifa/ })).toBeInTheDocument()
  })
})
