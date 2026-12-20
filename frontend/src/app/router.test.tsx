import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/renderApp'

describe('AppRouter', () => {
  it('renders the public home route', async () => {
    renderApp('/')
    expect(await screen.findByRole('heading', { name: 'Cafe Lin' })).toBeInTheDocument()
  })

  it('renders a not-found state for unknown routes', async () => {
    renderApp('/missing')
    expect(await screen.findByRole('heading', { name: 'הדף לא נמצא' })).toBeInTheDocument()
  })

  it('sends guests from reservations to login', async () => {
    renderApp('/reservations')
    expect(await screen.findByRole('heading', { name: 'כניסה' })).toBeInTheDocument()
  })
})
