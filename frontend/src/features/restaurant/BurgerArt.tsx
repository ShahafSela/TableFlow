// Implements: F-01 (burger restaurant illustration)
export function BurgerArt({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <rect width="400" height="220" fill="#ead9c3" />
      {/* table */}
      <rect x="0" y="172" width="400" height="48" fill="#dcc6a8" />
      <ellipse cx="200" cy="186" rx="112" ry="12" fill="#c9b08e" />
      {/* bottom bun */}
      <path d="M118 154h164v12a18 18 0 0 1-18 18H136a18 18 0 0 1-18-18z" fill="#d9964a" />
      {/* patty, cheese, tomato, lettuce */}
      <rect x="112" y="132" width="176" height="24" rx="12" fill="#6b3b24" />
      <path d="M120 124h160l-22 20-18-12-24 16-26-16-20 12z" fill="#f2b63c" />
      <rect x="122" y="112" width="156" height="13" rx="6.5" fill="#c8452f" />
      <path d="M110 110c12-12 24 6 36-4s24 8 36-2 24 10 36 0 24 8 36-2 24 2 36 8c-6 10-20 8-30 4s-24 10-36 2-24 8-36 0-24 8-36 0-30 6-42-6z" fill="#6a9a5f" />
      {/* top bun and sesame */}
      <path d="M116 100c0-38 38-62 84-62s84 24 84 62c0 4-3 6-7 6H123c-4 0-7-2-7-6z" fill="#e2a256" />
      <path d="M164 66l8-3M196 56h8M232 64l8 3M180 82l8-2M216 80l8 2" stroke="#fbeed3" strokeWidth="5" strokeLinecap="round" />
      {/* fries */}
      <g transform="translate(-20 0)">
        <path d="M322 110l4 50M334 100l2 60M346 106l-2 54M358 114l-6 46" stroke="#f2c14e" strokeWidth="8" strokeLinecap="round" />
        <path d="M312 140h54l-7 44h-40z" fill="#b23a2b" />
      </g>
    </svg>
  )
}
