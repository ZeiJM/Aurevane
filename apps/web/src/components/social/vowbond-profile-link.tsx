'use client'

import { useEffect, useState } from 'react'

export function VowbondProfileLink({ characterId }: { characterId: string }) {
  const [partner, setPartner] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    void fetch(`/api/vowbond/profile/${encodeURIComponent(characterId)}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) return
        const body = (await response.json()) as { partner?: unknown }
        if (!controller.signal.aborted && typeof body.partner === 'string') setPartner(body.partner)
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [characterId])

  if (!partner) return null
  return (
    <div>
      <dt>Vowbond partner</dt>
      <dd>{partner}</dd>
    </div>
  )
}
