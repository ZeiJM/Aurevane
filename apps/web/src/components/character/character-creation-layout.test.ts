import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { APPEARANCE_RACES } from '@/appearance/appearance-authored-catalog'

import { CharacterCreationExperience } from './character-creation-experience'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

describe('Character Creation layout ownership', () => {
  it('shows the spell-lit coastal illustration and one portrait per race on entry', () => {
    const markup = renderToStaticMarkup(
      createElement(CharacterCreationExperience, { slotIndex: 0 }),
    )
    expect(markup).toContain('whisper-coast-v01.webp')
    const raceNames = Object.values(APPEARANCE_RACES)
    expect(markup.match(/name="portrait"/gu)).toHaveLength(raceNames.length)
    for (const name of raceNames) expect(markup).toContain(`<span>${name}</span>`)
  })

  it('offers the manual builder without a separate starter outfit picker', () => {
    const markup = renderToStaticMarkup(
      createElement(CharacterCreationExperience, { slotIndex: 0 }),
    )

    expect(markup).toContain('Build my character')
    expect(markup).not.toContain('First appearance')
    expect(markup).not.toContain('name="appearance"')
  })

  it('does not hide live choices through obsolete pronoun-position selectors', () => {
    const css = readFileSync(
      new URL('../../app/profile-ui-readability-pass.css', import.meta.url),
      'utf8',
    )
    expect(css).not.toContain("[data-step='identity'] fieldset:nth-of-type(2)")
    expect(css).not.toContain("[data-step='review'] dl > div:nth-child(5)")
  })
})
