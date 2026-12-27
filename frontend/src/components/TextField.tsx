// Implements: F-03, F-07, F-09, F-10 (labelled form fields)
import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import styles from './ui.module.css'

type FieldMeta = { label: string; error?: string; hint?: string }

export function TextField({ label, error, hint, ...props }: InputHTMLAttributes<HTMLInputElement> & FieldMeta) {
  const id = useId()
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className={styles.input}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        {...props}
      />
      {error || hint ? (
        <span id={`${id}-note`} className={error ? styles.fieldError : styles.fieldHint}>
          {error ?? hint}
        </span>
      ) : null}
    </div>
  )
}

export function SelectField({
  label,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & FieldMeta & { children: ReactNode }) {
  const id = useId()
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <select id={id} className={styles.input} {...props}>
        {children}
      </select>
    </div>
  )
}
