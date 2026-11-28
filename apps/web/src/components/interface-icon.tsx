const paths = {
  atlas: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15',
  nearby:
    'M15.5 20H3v-2a4 4 0 0 1 4-4h4.5a4 4 0 0 1 4 4v2ZM13 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm6.5 12.5H22v-2a4 4 0 0 0-4-4h-.5m-1-10a3.5 3.5 0 0 1 0 7',
  places: 'M20 10c0 5-8 11-8 11s-8-6-8-11a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  missions:
    'M7 4h10a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm2 5 1 1 2-2m2 1h2m-7 7 1 1 2-2m2 1h2',
  chat: 'M4 5h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9l-5 3v-3H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm3 7h10',
  settings:
    'm10 3-.7 2.6-1.7 1L5 6l-2 3.5L5 11v2l-2 1.5L5 18l2.6-.6 1.7 1L10 21h4l.7-2.6 1.7-1 2.6.6 2-3.5L19 13v-2l2-1.5L19 6l-2.6.6-1.7-1L14 3h-4Zm5 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  label: 'M4 4h8l8 8-8 8-8-8V4Zm4 4h.01',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-5v5l3 2',
  weather:
    'M3 11a6 6 0 0 1 10-4m-5-4V2M4 5 2.5 3.5M3 9H1m5 7a4 4 0 0 1 4-4 5 5 0 0 1 9.5 1.5H20a3 3 0 0 1 0 6H9a3 3 0 0 1-3-3Z',
  details: 'M4 5h16M4 12h16M4 19h16M8 3v4m8 3v4m-5 3v4',
  close: 'm6 6 12 12M18 6 6 18',
  chevron: 'm6 9 6 6 6-6',
  swap: 'M20 7a9 9 0 1 0 1 9M20 3v5h-5',
  smile: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-13 2a5 5 0 0 0 8 0M9 9h.01M15 9h.01',
  send: 'm3 10 18-7-7 18-3-8-8-3Zm8 3 5-5',
  reply: 'm9 5-6 6 6 6m-6-6h10a7 7 0 0 1 7 7v1',
  route:
    'M6 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm16 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM6 7h9a3 3 0 0 1 0 6H9a2 2 0 1 0 0 4h9',
  stop: 'M6 6h12v12H6z',
  open: 'M7 17 17 7M7 7h10v10',
} as const

export function InterfaceIcon({
  name,
  className,
}: {
  name: keyof typeof paths
  className?: string
}) {
  return (
    <svg
      className={className}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={paths[name]} />
    </svg>
  )
}
