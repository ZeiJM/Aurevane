import { expect, it, vi } from 'vitest'
import { createAppearancePreviewCache } from './appearance-preview-assets'

it('shares preview and save asset decoding and keeps recently used assets only', async () => {
  const load = vi.fn<(asset: string) => Promise<void>>().mockResolvedValue(undefined)
  const get = createAppearancePreviewCache(load, 2)
  const first = get('portrait')
  expect(get('portrait')).toBe(first)
  await first
  await get('sprite')
  await get('portrait')
  expect(load.mock.calls.flat()).toEqual(['portrait', 'sprite'])
  await get('expression')
  await get('sprite')
  expect(load.mock.calls.flat()).toEqual(['portrait', 'sprite', 'expression', 'sprite'])
})

it('retries a failed asset on the next selection', async () => {
  const load = vi
    .fn<(asset: string) => Promise<void>>()
    .mockResolvedValue(undefined)
    .mockRejectedValueOnce(new Error('offline'))
  const get = createAppearancePreviewCache(load)
  await expect(get('sprite')).rejects.toThrow('offline')
  await expect(get('sprite')).resolves.toBeUndefined()
  expect(load).toHaveBeenCalledTimes(2)
})
