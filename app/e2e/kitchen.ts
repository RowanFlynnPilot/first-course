// The fixture every e2e test uses: a fake Supabase behind the page, and a
// check after each test that nothing went wrong quietly.

import { test as base, expect, type Page } from '@playwright/test'
import { DOUBLE_TAP_MS } from '../src/lib/cooking'
import { EMAIL, FakeSupabase, SUPABASE_URL, type Seed } from './fakeSupabase'

export { expect }
export { EMAIL, PASSWORD } from './fakeSupabase'

export interface Kitchen {
  readonly backend: FakeSupabase
  /** Seeds the fake, then opens a hash route such as './' or '#/chef'. */
  open(route: string, seed?: Seed): Promise<void>
  /** This test ends on the error screen, which React also logs to the console. */
  expectErrorScreen(): void
}

/** When a test's page opens, unless the test installs a clock of its own: a Thursday evening, Central time. */
export const SEEDED_EVENING = new Date('2026-10-15T18:00:00-05:00')

export const test = base.extend<{ kitchen: Kitchen }>({
  // Playwright calls the second argument `use`; named `provide` here so lint does not take it for a React hook.
  kitchen: async ({ page, baseURL }, provide) => {
    const backend = new FakeSupabase()
    const pageErrors: string[] = []
    const consoleErrors: string[] = []
    // The app is served whole from its own site (fonts included); only Supabase is elsewhere.
    const otherSites: string[] = []
    const own = new URL(baseURL ?? '').origin
    let errorScreenExpected = false
    page.on('pageerror', (error) => pageErrors.push(error.message))
    // The context's requests, not only the page's: a service worker's (offline.e2e.ts) count too.
    page.context().on('request', (request) => {
      const url = new URL(request.url())
      if (url.protocol === 'data:' || url.protocol === 'blob:') return
      if (url.origin !== own && url.origin !== SUPABASE_URL) otherSites.push(request.url())
    })
    page.on('console', (message) => {
      // Chrome logs every 4xx and 5xx response. The fake records the ones that matter.
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
        consoleErrors.push(message.text())
      }
    })
    await page.route(`${SUPABASE_URL}/**`, (route) => backend.handle(route))
    // Every test runs on an evening two weeks after the seeds' cooks (October 1, 2026), unless it sets its
    // own: on the wall clock the cooks would be months old, and every seeded menu the "Welcome back" one.
    await page.clock.install({ time: SEEDED_EVENING })

    await provide({
      backend,
      async open(route, seed = {}) {
        await backend.load(page, seed)
        await page.goto(route)
      },
      expectErrorScreen() {
        errorScreenExpected = true
      },
    })

    expect(backend.unhandled, 'requests the fake Supabase does not handle').toEqual([])
    expect(otherSites, 'requests to other sites').toEqual([])
    expect(pageErrors, 'uncaught errors on the page').toEqual([])
    if (!errorScreenExpected) expect(consoleErrors, 'console errors').toEqual([])
  },
})

// ── Seeds ──

/** Signed in, chef named Remy, nothing cooked. */
export const FRESH: Seed = {}

/** Safari on an iPhone, for what cook mode offers only there (the iPhone’s own timer). */
export const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'

/** The salad cooked once at Decent: knife basics and seasoning learned, the sheet pan open. */
export const SALAD_DONE: Seed = { logs: [{ recipe: 'chopped-salad', rating: 2 }] }

// ── Steps a cook takes ──

/** A tap on "Finish and log it" right after "Next step" is taken for a double tap and ignored: wait as a reader would. */
export async function readTheLastStep(page: Page) {
  await page.waitForTimeout(DOUBLE_TAP_MS + 50)
}

/** From step 0 of cook mode to the log form, one step at a time. Returns the number of steps. */
export async function cookThrough(page: Page): Promise<number> {
  await page.getByRole('link', { name: 'Everything is out' }).click()
  // The counter also carries the step's words for a screen reader, after "Step 3 of 8".
  const count = page.locator('.cook-count')
  await expect(count).toHaveText(/^Step 1 of \d+\./)
  const last = Number(/^Step 1 of (\d+)/.exec((await count.textContent()) ?? '')?.[1])
  for (let step = 1; step < last; step += 1) {
    await expect(count).toHaveText(new RegExp(`^Step ${step} of ${last}\\.`))
    await page.getByRole('link', { name: 'Next step' }).click()
  }
  await expect(count).toHaveText(new RegExp(`^Step ${last} of ${last}\\.`))
  await readTheLastStep(page)
  await page.getByRole('link', { name: 'Finish and log it' }).click()
  await expect(page.getByRole('heading', { name: 'How did it go?' })).toBeVisible()
  return last
}

export async function rateAndSave(page: Page, rating: 'Rough' | 'Decent' | 'Nailed it', notes = '') {
  await page.getByRole('radio', { name: new RegExp(`^${rating}`) }).check()
  if (notes !== '') await page.getByLabel('One thing to do differently next time').fill(notes)
  await page.getByRole('button', { name: 'Save this cook' }).click()
}

/** The phone is put away for some minutes, then looked at again. Needs page.clock installed. */
export async function awayFor(page: Page, minutes: number) {
  const show = (state: 'hidden' | 'visible') =>
    page.evaluate((next) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: next })
      document.dispatchEvent(new Event('visibilitychange'))
    }, state)
  await show('hidden')
  await page.clock.fastForward(`${String(minutes).padStart(2, '0')}:00`)
  await show('visible')
}

/** An init script that counts every oscillator the page starts: one per beep. */
export const COUNT_BEEPS = () => {
  const counter = window as unknown as { beeps: number }
  counter.beeps = 0
  const start = OscillatorNode.prototype.start
  OscillatorNode.prototype.start = function (this: OscillatorNode, ...args: Parameters<OscillatorNode['start']>) {
    counter.beeps += 1
    return start.apply(this, args)
  }
}

/** An email link landing on a phone signed out asks first (App.tsx): the cook says yes. */
export async function useTheLink(page: Page, email: string = EMAIL) {
  await expect(page.getByRole('heading', { name: 'Sign in with this link?' })).toBeVisible()
  await expect(page.getByText(`This email link signs in as ${email}.`)).toBeVisible()
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

/** The cart's grocery checks, as the phone keeps them (lib/cart.ts), sorted. */
export async function phoneChecks(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.startsWith('first-course:cart:'))
    return key === undefined ? [] : (JSON.parse(localStorage.getItem(key) ?? '{}') as { checks: string[] }).checks.toSorted()
  })
}

/** The storage key of a recipe's timers on the phone, for the seeded cook (lib/timers.ts). */
export function timersKey(backend: { readonly userId: string }, recipeId: string): string {
  return `first-course:timers:${backend.userId}:${recipeId}`
}

/** The after-cook notice on the menu: what the cook just logged earned. */
export function cookNotice(page: Page) {
  return page.getByRole('region', { name: 'This cook' })
}

/** The notice's sentences, in order: what the cooking did, then why no XP or a promotion, an extra, the kit. */
export function noticeLines(page: Page) {
  return cookNotice(page).locator('.notice-line')
}

/** The head of the notice: the dish and its rating ("Chopped salad with lemon vinaigrette: Decent"). */
export function noticeDish(page: Page) {
  return cookNotice(page).locator('.notice-dish')
}

/** The notice's figures, each as shown: "+180", a new level, "$16.76". */
export function noticeFigures(page: Page) {
  return cookNotice(page).locator('.notice-figures dd')
}

/** A recipe's row in the menu's courses and the usual, not its plate on the shelf above. */
export function menuRow(page: Page, name: RegExp) {
  return page.locator('section.section').getByRole('link', { name })
}
