export function nearbySlots(slots: string[], selected: string, radius = 2): string[] {
  const index = slots.indexOf(selected)
  if (index < 0) {
    return slots.slice(0, radius * 2)
  }

  return slots.filter((slot, slotIndex) => slot !== selected && Math.abs(slotIndex - index) <= radius)
}
