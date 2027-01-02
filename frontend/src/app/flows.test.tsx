// Implements: F-02, F-03, F-06, F-07, F-09, F-10 (end-to-end flows on mock services)
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { addDays, todayIso } from '../lib/dates'
import { renderApp } from '../test/renderApp'

async function signIn(user: ReturnType<typeof userEvent.setup>, email: string) {
  await user.type(await screen.findByLabelText('אימייל'), email)
  await user.type(screen.getByLabelText('סיסמה'), 'Password1')
  await user.click(screen.getByRole('button', { name: 'כניסה' }))
}

describe('flows', () => {
  beforeEach(() => sessionStorage.clear())
  afterEach(cleanup)

  it('books through sign-in, then cancels', async () => {
    const user = userEvent.setup()
    renderApp(`/book?restaurant=MAIN&date=${addDays(todayIso(), 2)}&time=19:30&guests=2`)

    await signIn(user, 'customer@tableflow.local')
    await user.type(await screen.findByLabelText('שם מלא'), 'דנה ישראלי')
    await user.type(screen.getByLabelText('טלפון'), '050-1234567')
    await user.click(screen.getByRole('button', { name: 'אישור הזמנה' }))

    expect(await screen.findByRole('heading', { name: 'השולחן שלך שמור' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'להזמנות שלי' }))
    await user.click(await screen.findByRole('button', { name: 'ביטול' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'כן, לבטל' }))
    expect(await screen.findByText('אין הזמנות קרובות')).toBeInTheDocument()
  })

  it('lets a manager add a table and rejects a duplicate number', async () => {
    const user = userEvent.setup()
    renderApp('/login?next=%2Fadmin%2Ftables')
    await signIn(user, 'manager@tableflow.local')

    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: 'הוספת שולחן' }))
    const number = screen.getByLabelText('מספר שולחן')
    await user.clear(number)
    await user.type(number, '1')
    await user.click(screen.getByRole('button', { name: 'שמירה' }))
    expect(screen.getByRole('alert')).toHaveTextContent('כבר קיים')

    await user.clear(number)
    await user.type(number, '9')
    await user.click(screen.getByRole('button', { name: 'שמירה' }))
    expect(await screen.findByRole('cell', { name: '9' })).toBeInTheDocument()
  })

  it('blocks a customer from the manager area', async () => {
    const user = userEvent.setup()
    renderApp('/login?next=%2Fadmin')
    await signIn(user, 'customer@tableflow.local')
    expect(await screen.findByRole('heading', { name: 'אין הרשאה' })).toBeInTheDocument()
  })

  it('replaces a forgotten password and keeps the destination', async () => {
    const user = userEvent.setup()
    renderApp('/login?next=%2Freservations')
    await user.type(await screen.findByLabelText('אימייל'), 'customer@tableflow.local')
    await user.click(screen.getByRole('link', { name: 'שכחתי סיסמה' }))

    expect(await screen.findByLabelText('אימייל')).toHaveValue('customer@tableflow.local')
    await user.click(screen.getByRole('button', { name: 'שליחת קוד' }))
    await user.type(await screen.findByLabelText('קוד אימות'), '000000')
    await user.type(screen.getByLabelText('סיסמה חדשה'), 'Changed22')
    await user.click(screen.getByRole('button', { name: 'שמירת הסיסמה' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('קוד האימות שגוי')

    await user.clear(screen.getByLabelText('קוד אימות'))
    await user.type(screen.getByLabelText('קוד אימות'), '123456')
    await user.click(screen.getByRole('button', { name: 'שמירת הסיסמה' }))

    expect(await screen.findByText('הסיסמה הוחלפה. אפשר להתחבר.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('סיסמה'), 'Changed22')
    await user.click(screen.getByRole('button', { name: 'כניסה' }))
    expect(await screen.findByRole('heading', { name: 'ההזמנות שלי' })).toBeInTheDocument()
  })

  it('explains a refused sign-in and offers email verification', async () => {
    const user = userEvent.setup()
    renderApp('/login')
    await user.type(await screen.findByLabelText('אימייל'), 'customer@tableflow.local')
    await user.type(screen.getByLabelText('סיסמה'), 'wrong-value')
    await user.click(screen.getByRole('button', { name: 'כניסה' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('אימייל או סיסמה שגויים')
    expect(screen.getByRole('link', { name: 'לאימות' })).toBeInTheDocument()
  })
})
