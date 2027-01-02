import type { BrowserContext, Page } from '@playwright/test'
import { expect, phoneChecks, SALAD_DONE, test } from './kitchen'

// Opening with no signal: the app shell's service worker (src/sw/) and the
// kitchen this phone kept (lib/snapshot.ts). The only tests that let the
// worker register (playwright.config.ts blocks it everywhere else).

test.use({ serviceWorkers: 'allow' })

const EVENING = new Date('2026-10-03T18:00:00-05:00')

/** Waits until the worker has kept the shell and answers for this page. */
async function shellKept(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
}

/** No signal at all: for the page, for the worker, and for Supabase. */
async function noSignal(context: BrowserContext, backend: { loseSignal(): void }) {
  backend.loseSignal()
  await context.setOffline(true)
}

async function signal(context: BrowserContext, backend: { restoreSignal(): void }) {
  await context.setOffline(false)
  backend.restoreSignal()
}

/** The phone is put in a pocket and taken out again: hidden, then looked at. */
async function lookAgain(page: Page) {
  for (const state of ['hidden', 'visible']) {
    await page.evaluate((next) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: next })
      document.dispatchEvent(new Event('visibilitychange'))
    }, state)
  }
}

/**
 * A newer deploy's worker takes over this page: its shell no longer holds the
 * page's own script, and the page hears the change of worker. A new sw.js
 * cannot be staged here, so this is what one leaves behind.
 */
async function newerDeployTakesOver(page: Page) {
  await page.evaluate(async () => {
    const [name] = (await caches.keys()).filter((each) => each.startsWith('first-course-'))
    if (name === undefined) throw new Error('No shell is kept')
    const own = document.querySelector<HTMLScriptElement>('script[src]')
    if (own === null) throw new Error('The page names no script')
    const shell = await caches.open(name)
    if (!(await shell.delete(own.src))) throw new Error(`The shell did not hold ${own.src}`)
    navigator.serviceWorker.dispatchEvent(new Event('controllerchange'))
  })
}

/** Marks this load of the page, and says later whether it is still the one on screen. */
const mark = (page: Page) => page.evaluate(() => void ((window as unknown as { sameLoad?: boolean }).sameLoad = true))
const sameLoad = (page: Page) => page.evaluate(() => (window as unknown as { sameLoad?: boolean }).sameLoad === true)

test.describe('a newer deploy, while the app is open', () => {
  test('the menu reloads into it the next time the phone is looked at, not under the cook’s eyes', async ({ page, kitchen }) => {
    await kitchen.open('./', SALAD_DONE)
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    await shellKept(page)
    await mark(page)
    await newerDeployTakesOver(page)
    // Being read: nothing moves.
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    expect(await sameLoad(page)).toBe(true)
    const loaded = page.waitForEvent('load')
    await lookAgain(page)
    await loaded
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    expect(await sameLoad(page)).toBe(false)
  })

  test('cook mode is never reloaded: the page waits for the menu', async ({ page, kitchen }) => {
    await kitchen.open('./#/cook/chopped-salad/3', SALAD_DONE)
    await expect(page.getByText('Step 3 of 8')).toBeVisible()
    await shellKept(page)
    await mark(page)
    await newerDeployTakesOver(page)
    await lookAgain(page)
    await page.getByRole('link', { name: 'Next step' }).click()
    await expect(page.getByText('Step 4 of 8')).toBeVisible()
    expect(await sameLoad(page)).toBe(true)
    // Nor is the recipe's page. Arriving at the menu is the moment.
    await page.getByRole('link', { name: 'Leave cook mode' }).click()
    await expect(page.getByRole('heading', { name: 'Chopped salad with lemon vinaigrette', level: 1 })).toBeVisible()
    expect(await sameLoad(page)).toBe(true)
    const loaded = page.waitForEvent('load')
    await page.getByRole('link', { name: 'Menu' }).click()
    await loaded
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    expect(await sameLoad(page)).toBe(false)
  })

  test('a worker that takes over a page of its own deploy reloads nothing', async ({ page, kitchen }) => {
    // Opened online just after a deploy: the page is already the new one, and its files are the kept ones.
    await kitchen.open('./', SALAD_DONE)
    await shellKept(page)
    await mark(page)
    await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange')))
    await lookAgain(page)
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    expect(await sameLoad(page)).toBe(true)
  })
})

test.describe('opening with no signal', () => {
  test('opens on the kitchen it last loaded, says when that was, and checks still stick', async ({ page, context, kitchen }) => {
    await page.clock.install({ time: EVENING })
    await kitchen.open('./', { ...SALAD_DONE, plan: ['sheet-pan-sausage'] })
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    await shellKept(page)

    await page.clock.fastForward('30:00')
    await noSignal(context, kitchen.backend)
    const reload = await page.reload()
    expect(reload?.fromServiceWorker()).toBe(true)
    // As of the load at six, not the open half an hour later.
    await expect(page.getByRole('status').filter({ hasText: 'No signal' })).toHaveText(
      /^No signal\. Your kitchen as of 6:00 PM\. You can still cook and check off your list\.\s*$/,
    )
    // Working as it should, not a failure.
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    await expect(page.getByRole('link', { name: /Remy/ })).toBeVisible()

    await page.getByRole('link', { name: /^This week/ }).click()
    await expect(page.getByRole('heading', { name: 'This week', level: 1 })).toBeVisible()
    const onion = page.getByRole('checkbox', { name: /Red onion/ })
    await onion.click()
    await expect(onion).toBeChecked()
    // Closed and opened again, still with no signal: the check is on the phone.
    await page.reload()
    await expect(page.getByRole('heading', { name: 'This week', level: 1 })).toBeVisible()
    await expect(onion).toBeChecked()
    expect(await phoneChecks(page)).toContain('red-onion')
  })

  test('catches up, and the banner goes, once there is signal', async ({ page, context, kitchen }) => {
    await kitchen.open('./', SALAD_DONE)
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    await shellKept(page)
    await noSignal(context, kitchen.backend)
    await page.reload()
    await expect(page.getByText(/^No signal\./)).toBeVisible()
    // Meanwhile another device logged a cook.
    kitchen.backend.writeElsewhere('cook_logs', { recipe_id: 'chopped-salad', rating: 2, cooked_on: '2026-10-02', notes: '' })
    await signal(context, kitchen.backend)
    // At the stove it is one line.
    await page.goto('./#/cook/chopped-salad/1')
    await expect(page.getByText('No signal. Your steps and timers still work.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0)
    await page.goto('./#/')
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByText(/^No signal\./)).toHaveCount(0)
    await expect(page.locator('a.row').filter({ hasText: 'Chopped salad' })).toContainText('2 of 3 good cooks')
  })

  test('with a sign-in past its hour, opens the kitchen at once, says it needs signal, and catches up when it renews', async ({
    page,
    context,
    kitchen,
  }) => {
    await page.clock.install({ time: EVENING })
    await kitchen.open('./', SALAD_DONE)
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    await shellKept(page)
    // Put away for hours: the stored sign-in's hour is up, so it must renew before anything can be read.
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find((name) => name.endsWith('-auth-token'))
      if (key === undefined) throw new Error('No stored sign-in')
      localStorage.setItem(key, JSON.stringify({ ...(JSON.parse(localStorage.getItem(key) ?? '{}') as object), expires_at: 1_700_000_000 }))
    })
    kitchen.backend.writeElsewhere('cook_logs', { recipe_id: 'chopped-salad', rating: 2, cooked_on: '2026-10-02', notes: '' })
    await noSignal(context, kitchen.backend)
    await page.reload()
    // At once, while the auth client is still trying the renewal: the kept kitchen, with no banner yet.
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    await expect(page.getByRole('heading', { name: 'No connection' })).toHaveCount(0)
    // The auth client tries the renewal for about half a minute before it gives up.
    await page.clock.runFor('00:45')
    await expect(page.getByRole('status').filter({ hasText: 'No signal' })).toHaveText(
      'No signal. Your kitchen as of 6:00 PM. You can still cook and check off your list. Your sign-in needs signal to renew: you are still signed in, and the kitchen catches up by itself.',
    )
    await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0)
    // A write needs signal; a check in the cart does not.
    await page.getByRole('link', { name: /^This week/ }).click()
    await expect(page.getByRole('heading', { name: 'This week', level: 1 })).toBeVisible()

    await signal(context, kitchen.backend)
    // The auth client renews in the background once its minute's wait is over; the same kitchen catches up.
    await page.clock.runFor('01:10')
    await expect(page.getByText(/^No signal\./)).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'This week', level: 1 })).toBeVisible()
    await page.getByRole('link', { name: 'Menu' }).click()
    await expect(page.locator('a.row').filter({ hasText: 'Chopped salad' })).toContainText('2 of 3 good cooks')
  })

  test('with the sign-in ended on another device, it goes to Sign in, and the phone forgets the kitchen', async ({
    page,
    context,
    kitchen,
  }) => {
    await page.clock.install({ time: EVENING })
    await kitchen.open('./', SALAD_DONE)
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    await shellKept(page)
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find((name) => name.endsWith('-auth-token'))
      if (key === undefined) throw new Error('No stored sign-in')
      localStorage.setItem(key, JSON.stringify({ ...(JSON.parse(localStorage.getItem(key) ?? '{}') as object), expires_at: 1_700_000_000 }))
    })
    await noSignal(context, kitchen.backend)
    await page.reload()
    await page.clock.runFor('00:45')
    await expect(page.getByText(/Your sign-in needs signal to renew/)).toBeVisible()
    kitchen.backend.endSessions()
    await signal(context, kitchen.backend)
    await page.clock.runFor('01:10')
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    expect(await page.evaluate(() => Object.keys(localStorage).filter((name) => name.startsWith('first-course:kitchen:')))).toEqual([])
  })

  test('signing out forgets the kitchen, so the next open with no signal has nothing to show', async ({ page, kitchen }) => {
    await kitchen.open('./', SALAD_DONE)
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    const kept = () => page.evaluate(() => Object.keys(localStorage).filter((name) => name.startsWith('first-course:kitchen:')))
    expect(await kept()).toHaveLength(1)
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    expect(await kept()).toEqual([])
  })
})

test.describe('a new deploy', () => {
  // The browser fetches sw.js out of Playwright's sight, so a new worker cannot be staged here without a
  // second build: which files a worker answers from its cache, and which old caches it clears, is
  // unit-tested (src/sw/route.test.ts). What is staged here is the page, which decides the deploy that runs.
  test('an online open runs the page the site serves now; with no signal, the page the worker kept', async ({ page, context, kitchen }) => {
    await kitchen.open('./', SALAD_DONE)
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    await shellKept(page)

    // A deploy lands. The worker asks the network for the page, so the deploy is staged on the context,
    // where the worker's requests are.
    await context.route('**/first-course/', async (route) => {
      const served = await route.fetch()
      const text = (await served.text()).replace('<title>First Course</title>', '<title>First Course</title><meta name="deploy" content="new" />')
      await route.fulfill({ response: served, body: text })
    })
    const online = await page.reload()
    expect(online?.fromServiceWorker()).toBe(true)
    await expect(page.locator('meta[name="deploy"]')).toHaveAttribute('content', 'new')
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')

    // With no signal, the page the worker kept when it installed: a page from the network is never kept
    // over it, since it may name scripts the worker does not have.
    await context.unrouteAll()
    await noSignal(context, kitchen.backend)
    await page.reload()
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    await expect(page.locator('meta[name="deploy"]')).toHaveCount(0)
  })

  test('a new page whose scripts do not arrive, or a host that is failing, opens the kept page', async ({ page, context, kitchen }) => {
    await kitchen.open('./', SALAD_DONE)
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    await shellKept(page)

    // One bar of signal: the new deploy's small page gets through, and its scripts stall.
    await context.route('**/assets/index-NEWDEPLOY.js', () => {})
    await context.route('**/first-course/', async (route) => {
      const served = await route.fetch()
      const text = (await served.text()).replace(/assets\/index-[^"]+\.js/, 'assets/index-NEWDEPLOY.js')
      await route.fulfill({ response: served, body: text })
    })
    await page.reload()
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking', { timeout: 10_000 })
    await expect(page.locator('script[src*="NEWDEPLOY"]')).toHaveCount(0)

    await context.unrouteAll()
    await context.route('**/first-course/', (route) => route.fulfill({ status: 503, body: 'Service unavailable' }))
    await page.reload()
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
  })

  test('keeps the app again after another site on the origin clears every cache', async ({ page, context, kitchen }) => {
    await kitchen.open('./', SALAD_DONE)
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    await shellKept(page)
    await page.evaluate(async () => {
      for (const name of await caches.keys()) await caches.delete(name)
    })
    await page.reload()
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    // Polled from here: waitForFunction takes an async check's promise for a yes.
    await expect
      .poll(() => page.evaluate(async () => (await caches.match(new URL('./', location.href).href, { ignoreVary: true })) !== undefined))
      .toBe(true)
    await noSignal(context, kitchen.backend)
    await page.reload()
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
  })
})
