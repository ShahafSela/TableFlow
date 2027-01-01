// Implements: F-02, F-03, F-06 (automatic table assignment for customers)
import { ApiError } from '../services/errors'
import type { AvailabilityService } from '../services/interfaces'
import type { AvailabilityQuery, AvailableTable } from '../services/types'

/** Fewest seats that still fit the party; ties go to the lowest table number. */
export function smallestFittingTable(
  tables: AvailableTable[],
  guests: number,
): AvailableTable | undefined {
  return tables
    .filter((table) => table.minSeats <= guests && guests <= table.maxSeats)
    .sort((a, b) => a.maxSeats - b.maxSeats || a.tableNumber - b.tableNumber)[0]
}

const MAX_ATTEMPTS = 3

/**
 * Runs `book` with the smallest free table. On a 409 (table taken meanwhile),
 * availability is refreshed and the next best table is tried. Throws a 409
 * when nothing is left.
 */
export async function withSmallestTable<T>(
  availability: Pick<AvailabilityService, 'getAvailability'>,
  query: AvailabilityQuery,
  book: (tableId: string) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const { availableTables } = await availability.getAvailability(query)
    const table = smallestFittingTable(availableTables, query.guests)
    if (!table) break
    try {
      return await book(table.tableId)
    } catch (caught) {
      if (!(caught instanceof ApiError && caught.status === 409)) throw caught
    }
  }
  throw new ApiError(409, 'No table is available for this date and time slot')
}
