// Implements: F-01, F-07 (TableFlow logo, for light and dark backgrounds)
export function Logo({ onDark = false, className }: { onDark?: boolean; className?: string }) {
  return (
    <img
      src={onDark ? '/tableflow-final-dark.svg' : '/tableflow-final.svg'}
      alt="TableFlow"
      width={399}
      height={96}
      className={className}
    />
  )
}
