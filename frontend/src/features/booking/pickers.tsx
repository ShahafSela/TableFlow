// Implements: F-02, F-06 (party size, date and time pickers shared by booking and editing)
import { useEffect, useRef, useState } from 'react'
import { buildDayChips, formatLongDate } from '../../lib/dates'
import styles from './pickers.module.css'
import { DAY_COUNT } from './slotRules'

export function GuestStepper({ value, max, onChange }: { value: number; max: number; onChange: (next: number) => void }) {
  return (
    <div className={styles.field}>
      <div>
        <p className={styles.label} id="guests-label">
          סועדים
        </p>
        <p className={styles.hint}>עד {max} בהזמנה מקוונת</p>
      </div>
      <div className={styles.stepper} role="group" aria-labelledby="guests-label">
        <button type="button" aria-label="סועד אחד פחות" disabled={value <= 1} onClick={() => onChange(value - 1)}>
          −
        </button>
        <output aria-live="polite" className={styles.num}>
          {value}
        </output>
        <button type="button" aria-label="סועד אחד נוסף" disabled={value >= max} onClick={() => onChange(value + 1)}>
          +
        </button>
      </div>
    </div>
  )
}

export function DayStrip({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const [days] = useState(() => buildDayChips(DAY_COUNT))
  const strip = useRef<HTMLDivElement>(null)

  // A preselected date (editing, or coming back to change it) may start off-screen.
  useEffect(() => {
    const selected = strip.current?.querySelector('[aria-checked="true"]')
    selected?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [])
  return (
    <div className={styles.block}>
      <p className={styles.label} id="date-label">
        תאריך
      </p>
      <div ref={strip} className={styles.days} role="radiogroup" aria-labelledby="date-label">
        {days.map((day) => (
          <button
            key={day.iso}
            type="button"
            role="radio"
            aria-checked={day.iso === value}
            aria-label={day.label}
            className={styles.day}
            onClick={() => onChange(day.iso)}
          >
            <span className={styles.dayName}>{day.short}</span>
            <span className={`${styles.dayNum} ${styles.num}`}>{day.num}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

export type SlotState = 'open' | 'full' | 'past'

export function SlotGrid({
  date,
  slots,
  value,
  stateOf,
  ready,
  onChange,
}: {
  date: string
  slots: string[]
  value: string | null
  stateOf: (slot: string) => SlotState
  ready: boolean
  onChange: (slot: string) => void
}) {
  const upcoming = slots.filter((slot) => stateOf(slot) !== 'past')
  return (
    <>
      <div className={styles.row}>
        <p className={styles.label} id="time-label">
          שעה
        </p>
        <p className={styles.hint}>{formatLongDate(date)}</p>
      </div>
      {slots.length === 0 ? (
        <div className={styles.slots} aria-hidden="true">
          {Array.from({ length: 8 }, (_, index) => (
            <span key={index} className={`${styles.slot} ${styles.slotSkeleton}`} />
          ))}
        </div>
      ) : upcoming.length === 0 ? (
        <p className={styles.hint}>שעות ההזמנה ליום הזה כבר עברו.</p>
      ) : (
        <div className={`${styles.slots}${ready ? '' : ` ${styles.pending}`}`} role="radiogroup" aria-labelledby="time-label">
          {upcoming.map((slot) => {
            const state = ready ? stateOf(slot) : 'open'
            const blocked = !ready || state !== 'open'
            return (
              <button
                key={slot}
                type="button"
                role="radio"
                aria-checked={value === slot}
                aria-disabled={blocked}
                aria-label={state === 'full' ? `${slot}, תפוס` : slot}
                data-state={state}
                className={styles.slot}
                onClick={() => {
                  if (!blocked) onChange(slot)
                }}
              >
                <bdi className={styles.num}>{slot}</bdi>
              </button>
            )
          })}
        </div>
      )}
    </>
  )
}
