import { defaultIncarnationAbility } from '@aurevane/game-core/combat/combat-incarnation-definitions'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { NexusIncarnation } from './nexus-incarnation'

it('shows both illustrated locked powers before choosing an Incarnation', () => {
  const html = renderToStaticMarkup(
    <NexusIncarnation characterId="player" initialIncarnation={null} canChoose />,
  )
  expect(html).toContain('aria-expanded="false"')
  expect(html).toContain('<strong>Ascension</strong>')
  expect(html).toContain('<strong>Severence</strong>')
  expect(html.match(/Locked/g)).toHaveLength(2)
  expect(html.match(/<svg/g)?.length).toBeGreaterThanOrEqual(2)
})

it('shows both selected power artworks as report controls without expanding the card', () => {
  const html = renderToStaticMarkup(
    <NexusIncarnation
      characterId="player"
      canChoose={false}
      initialIncarnation={{
        id: 'the-interstice',
        version: 2,
        definition: defaultIncarnationAbility('the-interstice'),
      }}
    />,
  )
  expect(html).toContain('Incarnation: The Interstice')
  expect(html).toContain('aria-label="Preview Ascension: Interpose"')
  expect(html).toContain('aria-label="Preview Severence: Split Moment · Heaven"')
  expect(html).toContain('aria-label="Preview Severence: Split Moment · Earth"')
  expect(html).toContain('/media/art/incarnations/interpose-v01.webp')
  expect(html).toContain('/media/art/incarnations/split-moment-earth-v01.webp')
  expect(html).not.toContain('<details')
})
