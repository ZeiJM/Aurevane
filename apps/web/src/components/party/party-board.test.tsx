import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'

import type { PartyView } from '@/party/contract'
import { PartyBoard } from './party-board'

const empty: PartyView = {
  party: null,
  otherCharacterName: null,
  otherCharacterPartyId: null,
  invitations: [],
}

it('shows a named invitation with separate consent controls', () => {
  const markup = renderToStaticMarkup(
    <PartyBoard
      characterId="self"
      initialView={{
        ...empty,
        invitations: [
          {
            id: 'invite',
            fromName: 'Yara Vale',
            partyId: 'team',
            expiresAt: '2026-12-11T21:15:00Z',
          },
        ],
      }}
    />,
  )
  expect(markup).toContain('Accept invitation from Yara Vale')
  expect(markup).toContain('Decline invitation from Yara Vale')
  expect(markup).toContain('Create party')
})

it('lets the member withdraw a readiness response and navigate to Expeditions', () => {
  const markup = renderToStaticMarkup(
    <PartyBoard
      characterId="self"
      initialView={{
        ...empty,
        party: {
          id: 'team',
          leaderCharacterId: 'friend',
          sentInvitations: [],
          members: [
            { characterId: 'self', name: 'Yara Vale', ready: true },
            { characterId: 'friend', name: 'Edda Vale', ready: true },
          ],
          readyCheck: { id: 'check', expiresAt: '2026-12-11T21:15:00Z' },
        },
      }}
    />,
  )
  expect(markup).toContain('Everyone is ready.')
  expect(markup).toContain('Withdraw readiness')
  expect(markup).toContain('href="/game/expeditions"')
  expect(markup).not.toContain('Invite a friend')
})

it('explains other-character membership and offers leaving without rendering its private roster', () => {
  const markup = renderToStaticMarkup(
    <PartyBoard
      characterId="self"
      initialView={{ ...empty, otherCharacterName: 'Edda Vale', otherCharacterPartyId: 'team' }}
    />,
  )
  expect(markup).toContain('Edda Vale is in a party')
  expect(markup).toContain('Leave Edda Vale’s party')
  expect(markup).not.toContain('Create party')
  expect(markup).not.toContain('Roster')
})
