// Implements: F-03, F-06, F-07, F-09, F-10 (buttons and button-styled links)
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import styles from './ui.module.css'

type Look = {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
  block?: boolean
  small?: boolean
}

function classes({ variant = 'primary', block, small }: Look, extra = '') {
  return [styles.btn, styles[variant], block && styles.block, small && styles.small, extra]
    .filter(Boolean)
    .join(' ')
}

export function Button({
  variant,
  block,
  small,
  className,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & Look & { children: ReactNode }) {
  return <button type={type} className={classes({ variant, block, small }, className)} {...props} />
}

export function ButtonLink({ variant, block, small, className, ...props }: LinkProps & Look) {
  return <Link className={classes({ variant, block, small }, className)} {...props} />
}
