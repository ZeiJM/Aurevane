const paths = {
  atlas:
    'M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9Zm3.6 5.4-2 5.2-5.2 2 2-5.2 5.2-2ZM12 1.5v2M12 20.5v2M1.5 12h2m17 0h2',
  nearby:
    'M3 19v-1a4.5 4.5 0 0 1 4.5-4.5H9A4.5 4.5 0 0 1 13.5 18v1H3Zm13.5-5.5H17a4 4 0 0 1 4 4V19h-4.5M11.5 8a3.25 3.25 0 1 1-6.5 0 3.25 3.25 0 0 1 6.5 0ZM15 5a3 3 0 1 1 0 6',
  places:
    'M12 20c-2.1-1.8-7-5.9-7-10.5a7 7 0 1 1 14 0c0 4.6-4.9 8.7-7 10.5Zm-3-10.5 3-3 3 3-3 3-3-3ZM6.5 21h11',
  missions:
    'M4.5 4.5h12a2 2 0 0 1 2 2v13h-13a2 2 0 0 1-2-2V6a1.5 1.5 0 0 1 1-1.5Zm2 0v15m4-10h4m-4 4h4M18.5 7l2 1.3 2-1.3v5l-2-1.2-2 1.2',
  village: 'M3 11 12 4l9 7m-16-1v10h14V10m-9 10v-6h4v6M16 7V4h3v5',
  shield: 'M12 3 4.5 6v5.5c0 4.6 2.8 7.5 7.5 9.5 4.7-2 7.5-4.9 7.5-9.5V6L12 3Zm0 4v10m-4-6h8',
  tavern:
    'M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-5 3v-3H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm7.6 3c.2 2.4-2.1 2.9-2.1 4.6-.6-.2-1-.7-1.2-1.3-.8.8-1 1.4-1 2.2a3.7 3.7 0 0 0 7.4 0c0-1.8-1.1-3.5-3.1-5.5Z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  settings: 'M5 5v14m7-14v14m7-14v14M3 8h4m3 7h4m3-6h4',
  label: 'M4 5h8l7 7-7 7-8-8V5Zm4 4h.01',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-5v5l3 2',
  weather:
    'M5 10a5 5 0 0 1 9-3m-5-4V2M4 5 2.5 3.5M3 9H1m5 7a4 4 0 0 1 4-4 5 5 0 0 1 9.5 1.5H20a3 3 0 0 1 0 6H9a3 3 0 0 1-3-3Z',
  details:
    'M5 5h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm8 0v14m3-10h2m-2 3h2',
  close: 'm6 6 12 12M18 6 6 18',
  chevron: 'm7 10 5 5 5-5',
  swap: 'M20 7a9 9 0 1 0 1 9M20 3v5h-5',
  smile: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-13 2a5 5 0 0 0 8 0M9 9h.01M15 9h.01',
  react:
    'M10 3c.8 4.3 2.7 6.2 7 7-4.3.8-6.2 2.7-7 7-.8-4.3-2.7-6.2-7-7 4.3-.8 6.2-2.7 7-7Zm9 11c.4 2.1 1.4 3.1 3.5 3.5-2.1.4-3.1 1.4-3.5 3.5-.4-2.1-1.4-3.1-3.5-3.5 2.1-.4 3.1-1.4 3.5-3.5Z',
  send: 'M3 10.5 21 3l-5.5 18-4.1-8.4L3 10.5Zm8.4 2.1L21 3',
  reply: 'm8 5-5 5 5 5m-5-5h10a7 7 0 0 1 7 7v2',
  route:
    'M6 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm16 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM6 7h8a3 3 0 0 1 0 6h-4a2 2 0 0 0 0 4h8',
  stop: 'M7 7h10v10H7z',
  music: 'M10 18V5l10-2v13M10 18c0 3-6 4-6 1s6-4 6-1Zm10-2c0 3-6 4-6 1s6-4 6-1Z',
  volume: 'M4 9h4l5-4v14l-5-4H4V9Zm12 0a4 4 0 0 1 0 6m2.5-8.5a7 7 0 0 1 0 11',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-1a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v1H4Z',
  items: 'M3 10a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v9H3v-9Zm0 2h18m-11 0v4h4v-4m-7-6v5m10-5v5',
  activity: 'M3 19h18M5 16l4-7 4 3 6-7M15 5h4v4',
  open: 'M7 17 17 7M7 7h10v10',
} as const

const accents: Partial<Record<keyof typeof paths, string>> = {
  atlas: 'm15.6 8.4-2 5.2-5.2 2 2-5.2 5.2-2Z',
  nearby:
    'M11.5 8a3.25 3.25 0 1 1-6.5 0 3.25 3.25 0 0 1 6.5 0ZM3 19v-1a4.5 4.5 0 0 1 4.5-4.5H9A4.5 4.5 0 0 1 13.5 18v1H3Z',
  places:
    'M12 20c-2.1-1.8-7-5.9-7-10.5a7 7 0 1 1 14 0c0 4.6-4.9 8.7-7 10.5Zm-3-10.5 3 3 3-3-3-3-3 3Z',
  missions: 'M6.5 5h12v14h-12z',
  tavern:
    'M12.6 7c.2 2.4-2.1 2.9-2.1 4.6-.6-.2-1-.7-1.2-1.3-.8.8-1 1.4-1 2.2a3.7 3.7 0 0 0 7.4 0c0-1.8-1.1-3.5-3.1-5.5Z',
  react: 'M10 3c.8 4.3 2.7 6.2 7 7-4.3.8-6.2 2.7-7 7-.8-4.3-2.7-6.2-7-7 4.3-.8 6.2-2.7 7-7Z',
  send: 'm11.4 12.6 4.1 8.4L21 3l-9.6 9.6Z',
}

export function InterfaceIcon({
  name,
  className,
}: {
  name: keyof typeof paths
  className?: string
}) {
  const accent = accents[name]

  return (
    <svg
      className={className}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'more' ? '2.85' : '1.75'}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {accent ? <path d={accent} fill="currentColor" fillOpacity="0.29" stroke="none" /> : null}
      <path d={paths[name]} />
    </svg>
  )
}
