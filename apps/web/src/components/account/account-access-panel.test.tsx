import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { AccountAccessPanel } from './account-access-panel'

vi.mock('next/navigation', () => ({ useRouter: () => ({}) }))

it('keeps credentials out of native navigation before the account form is hydrated', () => {
  const html = renderToStaticMarkup(
    <AccountAccessPanel
      authConfig={{
        url: 'https://acceptance.example.test',
        publishableKey: 'test-publishable-key',
      }}
    />,
  )

  expect(html).toMatch(/<form\b[^>]*\bmethod="post"/)
  for (const name of ['email', 'password']) {
    const input = html.match(new RegExp(`<input\\b[^>]*\\bname="${name}"[^>]*>`))?.[0]
    expect(input).toContain('disabled=""')
  }
  expect(html.match(/<button\b[^>]*\btype="submit"[^>]*>/)?.[0]).toContain('disabled=""')
})
