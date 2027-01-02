// Cook mode read aloud (lib/speech.ts): what the phone is asked to say, and
// that it says nothing unless the cook turned it on. The browser's voice is
// replaced by a stub that writes down each request.

import type { Page } from '@playwright/test'
import { recipeById } from '../src/curriculum/recipes'
import { pathTo } from '../src/lib/progress'
import { expect, SALAD_DONE, test } from './kitchen'

const SIX_PM = new Date('2026-10-09T18:00:00-05:00')

/** An init script: the browser's voice, replaced by a list of what it was asked to say ("cancel" for a stop). */
const STUB_SPEECH = () => {
  const heard: string[] = []
  ;(window as unknown as { heard: string[] }).heard = heard
  class Utterance {
    lang = ''
    readonly text: string
    constructor(text: string) {
      this.text = text
    }
  }
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: Utterance })
  Object.defineProperty(window, 'speechSynthesis', {
    configurable: true,
    value: {
      speak: (utterance: Utterance) => heard.push(utterance.text),
      cancel: () => heard.push('cancel'),
    },
  })
}

/** What the page asked the voice to say, without the stops (and without the silent wake-up). */
function said(page: Page) {
  return page.evaluate(() => (window as unknown as { heard: string[] }).heard.filter((text) => text !== 'cancel' && text !== ''))
}

const sheetPan = recipeById('sheet-pan-sausage')
const steps = sheetPan.content.steps
const step = (n: number) => steps[n - 1]?.text ?? ''
const potatoes = steps.flatMap(({ timer }) => (timer === null ? [] : [timer])).find(({ label }) => label === 'Potatoes')

test.describe('reading cook mode aloud', () => {
  test('is off by default: the phone says nothing, on Next step or at a ring', async ({ page, kitchen }) => {
    await page.clock.install({ time: SIX_PM })
    await page.addInitScript(STUB_SPEECH)
    await kitchen.open('#/cook/sheet-pan-sausage/0', SALAD_DONE)
    await expect(page.getByRole('checkbox', { name: /Read steps and timers aloud/ })).not.toBeChecked()
    await page.getByRole('link', { name: 'Everything is out' }).click()
    await page.getByRole('link', { name: 'Next step' }).click()
    await page.getByRole('link', { name: 'Next step' }).click()
    await expect(page.locator('.cook-count')).toHaveText(/^Step 3 of/)
    await page.getByRole('button', { name: 'Start 15:00 timer' }).click()
    await page.clock.fastForward('15:01')
    await expect(page.getByRole('timer')).toContainText('Time is up')
    await page.clock.runFor('00:03')
    expect(await said(page)).toEqual([])
  })

  test('turned on, it says so, then reads each new step, in the words a cook would say', async ({ page, kitchen }) => {
    await page.addInitScript(STUB_SPEECH)
    await kitchen.open('#/cook/sheet-pan-sausage/0', SALAD_DONE)
    await page.getByRole('checkbox', { name: /Read steps and timers aloud/ }).check()
    expect(await said(page)).toEqual(['Reading steps and timers aloud.'])
    await page.getByRole('link', { name: 'Everything is out' }).click()
    await expect(page.locator('.cook-count')).toHaveText(/^Step 1 of 8/)
    await page.getByRole('link', { name: 'Next step' }).click()
    await expect(page.locator('.cook-count')).toHaveText(/^Step 2 of 8/)
    expect(await said(page)).toEqual([
      'Reading steps and timers aloud.',
      `Step 1 of 8. ${step(1).replace('425°F', '425 degrees Fahrenheit')}`,
      `Step 2 of 8. ${step(2)}`,
    ])
    // Kept on this phone for this cook: on again the next time cook mode opens.
    await page.getByRole('link', { name: 'Leave cook mode' }).click()
    await page.goto('#/cook/sheet-pan-sausage/0')
    await expect(page.getByRole('checkbox', { name: /Read steps and timers aloud/ })).toBeChecked()
  })

  test('says what a timer says when it rings, after the beeps, and a tap that ends the ring stops it', async ({ page, kitchen }) => {
    if (potatoes === undefined) throw new Error('The sheet pan has no Potatoes timer')
    await page.clock.install({ time: SIX_PM })
    await page.addInitScript(STUB_SPEECH)
    await kitchen.open('#/cook/sheet-pan-sausage/0', SALAD_DONE)
    await page.getByRole('checkbox', { name: /Read steps and timers aloud/ }).check()
    await page.goto('#/cook/sheet-pan-sausage/3')
    await page.getByRole('button', { name: 'Start 15:00 timer' }).click()
    await page.getByRole('link', { name: 'Next step' }).click()
    await expect(page.locator('.cook-count')).toHaveText(/^Step 4 of 8/)
    // Time moves only when the test moves it.
    await page.clock.pauseAt(SIX_PM.getTime() + 60_000)
    await page.clock.fastForward('15:00')
    await expect(page.getByRole('link', { name: 'Potatoes: time is up' })).toBeVisible()
    // Not under the three beeps: once they are over.
    expect(await said(page)).not.toContain(`Potatoes: time is up. ${potatoes.done}`)
    await page.clock.fastForward('00:02')
    await expect.poll(() => said(page)).toContain(`Potatoes: time is up. ${potatoes.done}`)

    // The cook taps the page to end the ring: the voice stops with it.
    const stops = () => page.evaluate(() => (window as unknown as { heard: string[] }).heard.filter((text) => text === 'cancel').length)
    const before = await stops()
    await page.locator('.cook-count').click()
    expect(await stops()).toBeGreaterThan(before)
  })

  test('says "stir it now" at each stir of a simmer, on whatever step the cook is on', async ({ page, kitchen }) => {
    const marinara = recipeById('marinara-pasta')
    await page.clock.install({ time: SIX_PM })
    await page.addInitScript(STUB_SPEECH)
    await kitchen.open('#/cook/marinara-pasta/0', { logs: pathTo(marinara, []).map((recipe) => ({ recipe: recipe.id, rating: 2 as const })) })
    await page.getByRole('checkbox', { name: /Read steps and timers aloud/ }).check()
    await page.goto('#/cook/marinara-pasta/6')
    await page.getByRole('button', { name: 'Start 20:00 timer' }).click()
    await page.getByRole('link', { name: 'Next step' }).click()
    await expect(page.locator('.cook-count')).toHaveText(/^Step 7 of/)
    await page.clock.fastForward('05:01')
    await expect(page.locator('.timer-chip-stir')).toHaveText('Sauce: stir it, then tap here')
    await page.clock.runFor('00:02')
    await expect.poll(() => said(page)).toContain('Sauce: stir it now.')
  })

  test('leaving cook mode stops the voice', async ({ page, kitchen }) => {
    await page.addInitScript(STUB_SPEECH)
    await kitchen.open('#/cook/sheet-pan-sausage/0', SALAD_DONE)
    await page.getByRole('checkbox', { name: /Read steps and timers aloud/ }).check()
    await page.getByRole('link', { name: 'Everything is out' }).click()
    await page.getByRole('link', { name: 'Leave cook mode' }).click()
    await expect(page.getByRole('heading', { name: sheetPan.title })).toBeVisible()
    const heard = await page.evaluate(() => (window as unknown as { heard: string[] }).heard)
    expect(heard.at(-1)).toBe('cancel')
  })
})
