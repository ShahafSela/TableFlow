import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../services/errors'
import type { AvailableTable } from '../services/types'
import { smallestFittingTable, withSmallestTable } from './assignTable'

const table = (id: number, minSeats: number, maxSeats: number): AvailableTable => ({
  tableId: String(id),
  tableNumber: id,
  minSeats,
  maxSeats,
})
const query = { date: '2030-01-01', time: '19:30', guests: 2 }
const serviceReturning = (...responses: AvailableTable[][]) => {
  const getAvailability = vi.fn()
  responses.forEach((availableTables) =>
    getAvailability.mockResolvedValueOnce({ ...query, availableTables }),
  )
  return { getAvailability }
}

describe('smallestFittingTable', () => {
  it('picks the smallest table that fits the party', () => {
    const tables = [table(6, 4, 8), table(3, 2, 4), table(2, 1, 2), table(1, 1, 2)]
    expect(smallestFittingTable(tables, 2)?.tableId).toBe('1')
    expect(smallestFittingTable(tables, 3)?.tableId).toBe('3')
    expect(smallestFittingTable(tables, 9)).toBeUndefined()
  })
})

describe('withSmallestTable', () => {
  it('refreshes availability after a 409 and books the next table', async () => {
    const service = serviceReturning([table(1, 1, 2), table(3, 2, 4)], [table(3, 2, 4)])
    const book = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(409, 'taken'))
      .mockResolvedValueOnce('ok')

    await expect(withSmallestTable(service, query, book)).resolves.toBe('ok')
    expect(service.getAvailability).toHaveBeenCalledTimes(2)
    expect(book.mock.calls).toEqual([['1'], ['3']])
  })

  it('throws 409 when the slot is full', async () => {
    const book = vi.fn()
    await expect(withSmallestTable(serviceReturning([]), query, book)).rejects.toMatchObject({
      status: 409,
    })
    expect(book).not.toHaveBeenCalled()
  })
})
