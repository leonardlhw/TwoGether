// Small line icons for the tab bar, drawn in the current text colour.

const base = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

export const HeartIcon = () => (
  <svg {...base}>
    <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z" />
  </svg>
)

export const PlanIcon = () => (
  <svg {...base}>
    <rect x="4" y="5" width="16" height="15" rx="2.5" />
    <path d="M8 3v4M16 3v4M4 10h16M8.5 14.5l2 2 4-4" />
  </svg>
)

export const MoneyIcon = () => (
  <svg {...base}>
    <rect x="3" y="6" width="18" height="13" rx="2.5" />
    <path d="M3 10h18M16 15h2" />
  </svg>
)

export const FoodIcon = () => (
  <svg {...base}>
    <path d="M4 11h16a8 8 0 0 1-16 0zM9 4c0 1.5 1 1.5 1 3M13 4c0 1.5 1 1.5 1 3" />
  </svg>
)

export const MoreIcon = () => (
  <svg {...base}>
    <circle cx="5.5" cy="12" r="1.2" />
    <circle cx="12" cy="12" r="1.2" />
    <circle cx="18.5" cy="12" r="1.2" />
  </svg>
)
