import { afterEach, describe, expect, it, vi } from 'vitest'
import firstPaintScript from '../../public/theme.js?raw'
import { chooseTheme, currentTheme } from './theme'

/** Stands in for a page: the stored choice, what the device prefers, and the attribute on `<html>`. */
function page(deviceDark: boolean, storageBlocked = false) {
  const dataset: { theme?: string } = {}
  const saved = new Map<string, string>()
  const blocked = () => {
    throw new Error('blocked')
  }
  vi.stubGlobal('document', { documentElement: { dataset } })
  vi.stubGlobal(
    'localStorage',
    storageBlocked
      ? { getItem: blocked, setItem: blocked }
      : {
          getItem: (key: string) => saved.get(key) ?? null,
          setItem: (key: string, value: string) => saved.set(key, value),
        },
  )
  vi.stubGlobal('matchMedia', () => ({ matches: deviceDark }))
  // public/theme.js is a plain script that the page runs before anything else.
  return { dataset, saved, load: () => new Function(firstPaintScript)() }
}

describe('colour mode', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('follows the device until the reader chooses', () => {
    for (const deviceDark of [true, false]) {
      const { dataset, load } = page(deviceDark)
      load()
      expect(dataset.theme).toBe(deviceDark ? 'dark' : 'light')
    }
  })

  it('keeps the choice over the device setting on the next visit', () => {
    const { dataset, saved, load } = page(true)
    load()
    chooseTheme('light')
    expect(currentTheme()).toBe('light')
    expect(saved.get('theme')).toBe('light')
    delete dataset.theme
    load()
    expect(dataset.theme).toBe('light')
  })

  it('still switches when storage is blocked', () => {
    const { dataset, load } = page(true, true)
    load()
    expect(dataset.theme).toBe('dark')
    chooseTheme('light')
    expect(currentTheme()).toBe('light')
  })
})
