// The kitchen the phone keeps for opening with no signal (lib/snapshot.ts).

import { describe, expect, it } from 'vitest'
import { memoryStorage } from './memoryStorage'
import { asOf, forgetSnapshots, loadSnapshot, saveSnapshot, type Snapshot } from './snapshot'

// Local times, so the words hold in any time zone the tests run in.
const LOADED = new Date(2026, 9, 31, 17, 12).getTime()

const KITCHEN: Snapshot = {
  loadedAt: LOADED,
  email: 'rowan@example.test',
  logs: Object.freeze([
    { id: 'a1', recipeId: 'chopped-salad', cookedOn: '2026-10-30', rating: 2, notes: 'Less onion.', troubles: ['tasted-flat'] },
    { id: 'a2', recipeId: 'soft-scrambled-eggs', cookedOn: '2026-10-31', rating: 3, notes: '', troubles: [] },
  ]),
  chef: { name: 'Remy', skin: 1, hair: 2, hairStyle: 0, facialHair: 0, glasses: 1, extras: [] },
  shop: {
    plan: ['seared-chicken-thighs', 'chopped-salad'],
    shopped: new Set(['seared-chicken-thighs']),
    shoppedOn: new Map([['seared-chicken-thighs', '2026-10-31']]),
    pantry: new Set(['kosher-salt', 'olive-oil']),
    prices: { groceries: new Map([['lemon', 89]]), orders: new Map([['chopped-salad', 1200]]) },
    kit: new Set(['chefs-knife', 'thermometer']),
  },
}

const KEY = 'first-course:kitchen:rowan'

/** The kitchen as stored, changed, for the tests of what is refused. */
function storedWith(change: Record<string, unknown>) {
  const storage = memoryStorage()
  saveSnapshot(storage, 'rowan', KITCHEN)
  storage.setItem(KEY, JSON.stringify({ ...(JSON.parse(storage.getItem(KEY) ?? '{}') as object), ...change }))
  return storage
}

describe('the kitchen kept on the phone', () => {
  it('comes back as it was saved, for its account only', () => {
    const storage = memoryStorage()
    saveSnapshot(storage, 'rowan', KITCHEN)
    expect(loadSnapshot(storage, 'rowan')).toEqual(KITCHEN)
    expect(loadSnapshot(storage, 'someone-else')).toBeNull()
  })

  it('comes back with a frozen log, as every log array is (progress is kept per array)', () => {
    const storage = memoryStorage()
    saveSnapshot(storage, 'rowan', KITCHEN)
    expect(Object.isFrozen(loadSnapshot(storage, 'rowan')?.logs)).toBe(true)
  })

  it('keeps an account with no chef yet', () => {
    const storage = memoryStorage()
    saveSnapshot(storage, 'rowan', { ...KITCHEN, chef: null, email: null })
    expect(loadSnapshot(storage, 'rowan')).toMatchObject({ chef: null, email: null })
  })

  it('forgets a copy kept in another format, rather than read it wrong', () => {
    for (const version of [undefined, 0, 1, 3]) {
      const storage = storedWith({ version })
      expect(loadSnapshot(storage, 'rowan')).toBeNull()
      expect(storage.getItem(KEY)).toBeNull()
    }
  })

  it('refuses a malformed copy, saying what is wrong', () => {
    expect(() => loadSnapshot(storedWith({ loadedAt: 'yesterday' }), 'rowan')).toThrow(
      'The kitchen saved on this phone is malformed: it has no time it was loaded',
    )
    expect(() => loadSnapshot(storedWith({ logs: {} }), 'rowan')).toThrow('the cook log is not a list')
    expect(() => loadSnapshot(storedWith({ logs: [{ ...KITCHEN.logs[0], rating: 4 }] }), 'rowan')).toThrow('cook a1 has rating 4')
    expect(() => loadSnapshot(storedWith({ shopped: ['chopped-salad', 'grilled-cheese'] }), 'rowan')).toThrow(
      'grilled-cheese is bought but not on the plan',
    )
    expect(() => loadSnapshot(storedWith({ prices: [['lemon', 0]] }), 'rowan')).toThrow('your price for lemon')
    expect(() => loadSnapshot(storedWith({ orders: [['chopped-salad', 0]] }), 'rowan')).toThrow('your order price for chopped-salad')
    expect(() => loadSnapshot(storedWith({ chef: { ...KITCHEN.chef, skin: 99 } }), 'rowan')).toThrow('the chef has skin 99')
    const storage = memoryStorage()
    storage.setItem(KEY, 'null')
    expect(() => loadSnapshot(storage, 'rowan')).toThrow('it is not a kitchen')
  })

  it('is forgotten as it is refused, so the next open loads the kitchen instead of failing for good', () => {
    // As after going back to a deploy that does not know a trouble the cook had checked off.
    const storage = storedWith({ logs: [{ ...KITCHEN.logs[0], troubles: ['not-a-trouble'] }] })
    expect(() => loadSnapshot(storage, 'rowan')).toThrow('not-a-trouble')
    expect(loadSnapshot(storage, 'rowan')).toBeNull()
  })

  it('refuses a recipe, ingredient or tool the menu no longer has, rather than drop it quietly', () => {
    expect(() => loadSnapshot(storedWith({ plan: ['unicorn-stew'] }), 'rowan')).toThrow('unicorn-stew')
    expect(() => loadSnapshot(storedWith({ pantry: ['unicorn'] }), 'rowan')).toThrow(
      'Your pantry has an ingredient the menu no longer has: unicorn',
    )
    expect(() => loadSnapshot(storedWith({ kit: ['wand'] }), 'rowan')).toThrow('Your kit has equipment the menu no longer has: wand')
  })

  it('is forgotten for every account at a sign-out, leaving the rest of the phone alone', () => {
    const storage = memoryStorage()
    saveSnapshot(storage, 'rowan', KITCHEN)
    saveSnapshot(storage, 'someone-else', KITCHEN)
    storage.setItem('first-course:cart:rowan', '{}')
    forgetSnapshots(storage)
    expect(loadSnapshot(storage, 'rowan')).toBeNull()
    expect(loadSnapshot(storage, 'someone-else')).toBeNull()
    expect(storage.getItem('first-course:cart:rowan')).toBe('{}')
  })
})

describe('when the kitchen on screen is from', () => {
  it('says the time for a load today, and the day too for one before', () => {
    expect(asOf(LOADED, LOADED + 60 * 60 * 1000)).toBe('5:12 PM')
    expect(asOf(LOADED, new Date(2026, 10, 1, 9, 0).getTime())).toBe('Oct 31, 5:12 PM')
  })
})
