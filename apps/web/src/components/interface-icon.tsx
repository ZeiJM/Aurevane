const paths = {
  atlas:
    'M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9Zm3.6 5.4-2 5.2-5.2 2 2-5.2 5.2-2ZM12 1.5v2M12 20.5v2M1.5 12h2m17 0h2',
  nearby:
    'M8.5 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 7v-1a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v1h-12Zm13-14a3.5 3.5 0 0 1 0 7m1.5 2h.5a4 4 0 0 1 4 4v1h-4',
  places: 'M12 21s-7-5.8-7-11a7 7 0 1 1 14 0c0 5.2-7 11-7 11Zm0-8.3 2.7-2.7L12 7.3 9.3 10l2.7 2.7Z',
  missions: 'M6 21V4m0 1h12l-2.5 3.5L18 12H6m0 9h11m-4-16v7',
  chat: 'M5 4h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-6l-5 3v-3H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm3 5h6m-6 2.5h3M11 19h7l3 2V10',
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
  open: 'M7 17 17 7M7 7h10v10',
} as const

const accents: Partial<Record<keyof typeof paths, string>> = {
  atlas: 'm15.6 8.4-2 5.2-5.2 2 2-5.2 5.2-2Z',
  nearby: 'M12 8.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z',
  places: 'm12 7.3 2.7 2.7-2.7 2.7-2.7-2.7 2.7-2.7Z',
  missions: 'M13 5h5l-2.5 3.5L18 12h-5V5Z',
  chat: 'M5 4h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-6l-5 3v-3H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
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
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {accent ? <path d={accent} fill="currentColor" fillOpacity="0.22" stroke="none" /> : null}
      <path d={paths[name]} />
    </svg>
  )
}
