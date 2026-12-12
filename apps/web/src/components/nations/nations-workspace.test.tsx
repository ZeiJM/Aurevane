import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

import type { NationIntroduction, NationsView } from './nations-view'
import { NationsWorkspace } from './nations-workspace'

const nation: NationIntroduction = {
  id: 'fixture-nation',
  version: 1,
  name: 'Test Nation',
  values: 'Protect the public road.',
  obligations: 'Help with relief convoys.',
  representative: 'Test Representative',
  sectorId: 'verdant-expanse',
  place: 'Verdant Expanse',
  acceptingPledges: true,
}

const initialView: NationsView = {
  version: 0,
  status: 'undecided',
  allegiance: null,
  nations: [],
  campaigns: [],
}

const render = (state: NationsView) =>
  renderToStaticMarkup(
    createElement(NationsWorkspace, {
      characterId: 'test-character',
      characterName: 'Test Adventurer',
      initialView: state,
    }),
  )

it('shows a usable neutral screen and saves deferral even before introductions open', () => {
  const markup = render(initialView)
  expect(markup).toContain('Decide later')
  expect(markup).toContain('No nation introductions have been published yet.')
  expect(markup).toContain('No nation campaigns have opened yet.')
})

it('introduces values, obligations and an Atlas location before a pledge can be reviewed', () => {
  const markup = render({ ...initialView, nations: [nation] })
  expect(markup).toContain('Review pledge to Test Nation')
  expect(markup).toContain('Protect the public road.')
  expect(markup).toContain('Help with relief convoys.')
  expect(markup).toContain('Test Representative')
  expect(markup).toContain('href="/game/world?destination=verdant-expanse"')
  expect(markup).not.toContain('Confirm pledge')
})

it('renders recorded allegiance, account campaign progress and an accurate pause state', () => {
  const markup = render({
    ...initialView,
    version: 1,
    status: 'pledged',
    allegiance: nation,
    nations: [{ ...nation, version: 2, acceptingPledges: false }],
    campaigns: [
      {
        id: 'fixture-run',
        title: 'Fixture relief',
        goal: 12,
        endsAt: '2026-12-12T12:00:00Z',
        status: 'paused',
        accountNationId: nation.id,
        creditedToday: true,
        arrivals: true,
        victories: true,
        entries: [{ nationId: nation.id, name: nation.name, contributions: 4 }],
      },
    ],
  })
  expect(markup).toContain('Leave allegiance')
  expect(markup).toContain('Paused')
  expect(markup).toContain('4 / 12')
  expect(markup).not.toContain('Open World')
})
