// Implements: F-01 (restaurant hero illustration)
export function PlateArt({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 400 220"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="400" height="220" fill="#ece5d6" />
      {/* linen runner */}
      <rect x="0" y="150" width="400" height="70" fill="#e4dcca" />
      <path d="M0 158h400M0 166h400" stroke="#d9cfba" strokeWidth="1.5" />
      {/* glass */}
      <circle cx="318" cy="70" r="26" fill="#f4efe4" stroke="#d6cdb9" strokeWidth="2" />
      <circle cx="318" cy="70" r="15" fill="#8e2f3a" opacity="0.82" />
      <circle cx="312" cy="64" r="4" fill="#fff" opacity="0.35" />
      {/* plate shadow + plate */}
      <ellipse cx="206" cy="122" rx="94" ry="90" fill="#d8cfbd" opacity="0.7" />
      <circle cx="200" cy="114" r="88" fill="#fbf8f1" />
      <circle cx="200" cy="114" r="66" fill="none" stroke="#ece5d6" strokeWidth="2" />
      {/* fish */}
      <path
        d="M146 118c18-24 62-34 98-14l18-14-4 24 4 22-18-12c-34 18-80 12-98-6z"
        fill="#d9a35b"
      />
      <path
        d="M168 104c4 8 4 20 0 28M186 98c5 10 5 26 0 36M204 98c5 10 5 26 0 36M222 102c4 8 4 20 0 28"
        stroke="#b57a35"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="160" cy="113" r="3" fill="#3b2a1a" />
      {/* lemon */}
      <circle cx="232" cy="152" r="16" fill="#f2d65c" />
      <circle cx="232" cy="152" r="11" fill="#f7e58f" />
      <path
        d="M232 141v22M221 152h22M224 144l16 16M240 144l-16 16"
        stroke="#f2d65c"
        strokeWidth="1.5"
      />
      {/* herbs */}
      <ellipse cx="176" cy="150" rx="10" ry="5" fill="#4f7d4a" transform="rotate(-25 176 150)" />
      <ellipse cx="190" cy="156" rx="9" ry="4.5" fill="#6a9a5f" transform="rotate(15 190 156)" />
      <ellipse cx="166" cy="78" rx="8" ry="4" fill="#4f7d4a" transform="rotate(30 166 78)" />
      {/* cutlery */}
      <rect x="62" y="40" width="6" height="132" rx="3" fill="#c9bfa9" />
      <rect x="78" y="40" width="6" height="132" rx="3" fill="#c9bfa9" />
    </svg>
  )
}
