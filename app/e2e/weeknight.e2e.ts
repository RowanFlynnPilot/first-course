// A real weeknight: what is ready tonight, a cook the phone interrupted, a
// simmer that needs stirring while the cook is on another step, and the
// timer's controls handing focus on.

import { recipeById } from '../src/curriculum/recipes'
import { pathTo } from '../src/lib/progress'
import { COUNT_BEEPS, expect, FRESH, rateAndSave, SALAD_DONE, test } from './kitchen'

const SIX_PM = new Date('2026-10-09T18:00:00-05:00')

/** Every ingredient a recipe uses: a pantry with all of them needs no shop. */
const everything = (id: string) => recipeById(id).content.ingredients.map((line) => line.ingredientId)

test.describe('tonight', () => {
  test('a suggestion the pantry covers leads with Start cooking, and says when dinner would be ready', async ({ page, kitchen }) => {
    await page.clock.install({ time: SIX_PM })
    await kitchen.open('./', { ...FRESH, pantry: everything('soft-scrambled-eggs') })
    const tray = page.locator('.tray')
    await expect(tray.getByRole('heading', { name: 'Cook this next: Soft scrambled eggs on toast' })).toBeVisible()
    // Fifteen minutes from six.
    await expect(tray.locator('.tray-body')).toContainText('15 minutes: start now and eat around 6:15 PM.')
    await expect(tray.locator('.actions > :not(.busy)').first()).toHaveText('Start cooking')
    await expect(tray.getByRole('button', { name: 'Add to this week' })).toHaveCount(0)
    // Dinner needs no plan and no shop, so "Where to start" drops those: what is unchecked, then the cooking.
    const start = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Where to start' }) })
    await expect(start.getByRole('listitem')).toHaveText([
      'Check off the kit you already own',
      'Cook soft scrambled eggs on toast, then log how it went',
    ])
    await expect(start.getByRole('link', { name: /^Cook soft scrambled eggs/ })).toHaveAttribute('href', '#/cook/soft-scrambled-eggs/0')
    await expect(start.getByText(/add this page to your home screen/)).toBeVisible()
  })

  test('with the kit and pantry checked off and dinner ready, where to start steps aside for the card', async ({ page, kitchen }) => {
    await page.clock.install({ time: SIX_PM })
    await kitchen.open('./', { ...FRESH, kit: ['fork'], pantry: everything('soft-scrambled-eggs') })
    const start = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Where to start' }) })
    await expect(start.getByText('You are set up. Cook tonight’s dish, then log how it went.')).toBeVisible()
    await expect(start.getByRole('listitem')).toHaveCount(0)
  })

  test('what was cooked today is not offered again tonight', async ({ page, kitchen }) => {
    await page.clock.install({ time: SIX_PM })
    await kitchen.open('./', {
      logs: [
        { recipe: 'chopped-salad', rating: 2 },
        { recipe: 'soft-scrambled-eggs', rating: 2, cookedOn: '2026-10-09' },
      ],
      plan: ['sheet-pan-sausage'],
      shopped: ['sheet-pan-sausage'],
      shoppedOn: { 'sheet-pan-sausage': '2026-10-09' },
      pantry: everything('soft-scrambled-eggs'),
    })
    await expect(page.getByRole('heading', { name: 'Groceries bought: Sheet-pan sausage and vegetables' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Also ready tonight, with what you have' })).toHaveCount(0)
  })

  test('other dinners that need no shop are listed under the suggestion, quickest first', async ({ page, kitchen }) => {
    await page.clock.install({ time: SIX_PM })
    await kitchen.open('./', {
      ...SALAD_DONE,
      plan: ['sheet-pan-sausage'],
      shopped: ['sheet-pan-sausage'],
      shoppedOn: { 'sheet-pan-sausage': '2026-10-09' },
      pantry: everything('soft-scrambled-eggs'),
    })
    await expect(page.getByRole('heading', { name: 'Groceries bought: Sheet-pan sausage and vegetables' })).toBeVisible()
    const tonight = page.getByRole('region', { name: 'Also ready tonight, with what you have' })
    await expect(tonight.getByRole('link')).toHaveText(['Soft scrambled eggs on toast15 minutes: eat around 6:15 PM'])
  })

  test('step 0 says when dinner would be ready, and lists the steps to read first', async ({ page, kitchen }) => {
    await page.clock.install({ time: SIX_PM })
    await kitchen.open('#/cook/sheet-pan-sausage/0', SALAD_DONE)
    await expect(page.getByText(/^Start now and you eat around \d+:\d\d [AP]M\.$/)).toBeVisible()
    await page.getByText('Read every step once first').click()
    await expect(page.locator('details ol.method > li')).toHaveCount(recipeById('sheet-pan-sausage').content.steps.length)
  })
})

test.describe('a cook the phone interrupted', () => {
  test('comes back from the menu at its step, with its timer still running', async ({ page, kitchen }) => {
    await page.clock.install({ time: SIX_PM })
    await kitchen.open('#/cook/sheet-pan-sausage/3', SALAD_DONE)
    await expect(page.locator('.cook-count')).toHaveText(/^Step 3 of 8/)
    await page.getByRole('button', { name: 'Start 15:00 timer' }).click()
    // The phone closes the installed app (the camera, a call): session storage goes, and it reopens at the menu.
    await page.evaluate(() => sessionStorage.clear())
    await page.goto('./')
    await page.reload()
    const resume = page.getByRole('region', { name: 'The cook in progress' })
    await expect(resume).toContainText('You were cooking Sheet-pan sausage and vegetables: step 3 of 8.')
    // Food may be in the oven: the card says when its timer ends.
    await expect(resume).toContainText('Potatoes timer: ends at 6:15 PM.')
    await resume.getByRole('link', { name: 'Back to step 3' }).click()
    await expect(page.getByRole('timer')).toContainText(/1[45]:\d\d/)
  })

  test('a cook logged on another device is not asked about again', async ({ page, kitchen }) => {
    await page.clock.install({ time: SIX_PM })
    await kitchen.open('#/cook/chopped-salad/8', FRESH)
    await page.getByRole('link', { name: 'Finish and log it' }).click()
    await expect(page.getByRole('heading', { name: 'How did it go?' })).toBeVisible()
    kitchen.backend.writeElsewhere('cook_logs', { recipe_id: 'chopped-salad', rating: 2, cooked_on: '2026-10-09', notes: '' })
    await page.goto('./')
    await expect(page.getByText('Cook this next')).toBeVisible()
    await expect(page.getByRole('region', { name: 'The cook in progress' })).toHaveCount(0)
  })

  test('logged from the menu the next morning, a cook is dated the evening it was finished', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-09T21:00:00-05:00') })
    await kitchen.open('#/cook/chopped-salad/8', FRESH)
    await page.getByRole('link', { name: 'Finish and log it' }).click()
    await expect(page.getByRole('heading', { name: 'How did it go?' })).toBeVisible()
    await page.goto('./')
    await expect(page.getByRole('region', { name: 'The cook in progress' })).toBeVisible()
    await page.clock.fastForward('10:00:00')
    await page.reload()
    await page.getByRole('region', { name: 'The cook in progress' }).getByRole('link', { name: 'Log it' }).click()
    await expect(page.getByLabel('Cooked on')).toHaveValue('2026-10-09')
    await rateAndSave(page, 'Decent')
    await expect(page.getByRole('region', { name: 'This cook' })).toBeVisible()
    expect(kitchen.backend.table('cook_logs')).toMatchObject([{ recipe_id: 'chopped-salad', cooked_on: '2026-10-09' }])
  })

  test('a cook finished but not logged asks how it went, until it is logged', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/chopped-salad/8', FRESH)
    await page.getByRole('link', { name: 'Finish and log it' }).click()
    await expect(page.getByRole('heading', { name: 'How did it go?' })).toBeVisible()
    await page.goto('./')
    const resume = page.getByRole('region', { name: 'The cook in progress' })
    await expect(resume).toContainText('You finished Chopped salad with lemon vinaigrette. How did it go?')
    await resume.getByRole('link', { name: 'Log it' }).click()
    await rateAndSave(page, 'Decent')
    await expect(page.getByRole('region', { name: 'This cook' })).toBeVisible()
    await expect(resume).toHaveCount(0)
  })

  test('“Not cooking it now” forgets it, timers and all', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-03T18:00:00-05:00') })
    await kitchen.open('#/cook/sheet-pan-sausage/3', SALAD_DONE)
    await page.getByRole('button', { name: 'Start 15:00 timer' }).click()
    await page.goto('./')
    const resume = page.getByRole('region', { name: 'The cook in progress' })
    // The timer is still counting, maybe food in the oven: asked first, as leaving cook mode does.
    const asked: string[] = []
    page.once('dialog', (dialog) => {
      asked.push(dialog.message())
      void dialog.accept()
    })
    await resume.getByRole('button', { name: 'Not cooking it now' }).click()
    expect(asked).toEqual(['A timer is still running. Stop it?'])
    await expect(resume).toHaveCount(0)
    // The card took its buttons with it: focus is on what the menu suggests, not the top of the page.
    await expect(page.locator('.tray-title')).toBeFocused()
    await page.reload()
    await expect(page.getByText('Cook this next')).toBeVisible()
    await expect(resume).toHaveCount(0)
    // Its timer went too: back in cook mode, it has not been started.
    await page.goto('#/cook/sheet-pan-sausage/3')
    await expect(page.getByRole('button', { name: 'Start 15:00 timer' })).toBeVisible()
  })

  test('a main and its side each keep their place and their timers', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/sheet-pan-sausage/3', SALAD_DONE)
    await page.getByRole('button', { name: 'Start 15:00 timer' }).click()
    // Another recipe's cook mode, opened meanwhile, keeps the first one's cook and its running timer.
    await page.goto('#/cook/chopped-salad/2')
    await page.goto('./')
    const resume = page.getByRole('region', { name: 'The cook in progress' })
    await expect(resume).toHaveCount(2)
    // The latest first.
    await expect(resume.first()).toHaveAccessibleName(/Chopped salad/)
    await expect(resume.last()).toContainText('Potatoes timer: ends at')
    await resume.last().getByRole('link', { name: 'Back to step 3' }).click()
    await expect(page.getByRole('button', { name: 'Stop timer' })).toBeVisible()
  })

  test('leaving cook mode on purpose leaves nothing to come back to', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/chopped-salad/4', FRESH)
    await page.getByRole('link', { name: 'Leave cook mode' }).click()
    await page.getByRole('link', { name: 'Menu' }).click()
    await expect(page.getByText('Cook this next')).toBeVisible()
    await expect(page.getByRole('region', { name: 'The cook in progress' })).toHaveCount(0)
  })
})

test.describe('a simmer that needs stirring', () => {
  const marinara = recipeById('marinara-pasta')
  const OPEN = { logs: pathTo(marinara, []).map((recipe) => ({ recipe: recipe.id, rating: 2 as const })) }

  test('beeps once, softly, and says "stir it now" every 5 minutes, on whatever step the cook is on', async ({ page, kitchen }) => {
    const beeps = () => page.evaluate(() => (window as unknown as { beeps: number }).beeps)
    await page.clock.install({ time: SIX_PM })
    await page.addInitScript(COUNT_BEEPS)
    await kitchen.open('#/cook/marinara-pasta/6', OPEN)
    await expect(page.locator('.cook-count')).toHaveText(/^Step 6 of/)
    await page.getByRole('button', { name: 'Start 20:00 timer' }).click()
    // A timer this long: the page can ring only while it is on screen.
    await expect(page.getByText(/^This page can ring only while it is on screen\./)).toBeVisible()
    await page.getByRole('link', { name: 'Next step' }).click()
    await expect(page.locator('.cook-count')).toHaveText(/^Step 7 of/)

    await page.clock.fastForward('05:01')
    const stir = page.locator('.timer-chip-stir')
    await expect(stir).toHaveText('Sauce: stir it, then tap here')
    await expect.poll(beeps).toBe(1)
    // Said in words too, for a screen reader: the beep carries none.
    await expect(page.getByText('Sauce: stir it now.', { exact: true })).toBeAttached()
    await stir.click()
    await expect(stir).toHaveCount(0)
    // The reminder went with its button: focus is on the way forward.
    await expect(page.getByRole('link', { name: 'Next step' })).toBeFocused()

    await page.clock.fastForward('05:00')
    await expect(stir).toBeVisible()
    await expect.poll(beeps).toBe(2)
    // The second stir is said again: the first one's words went after a few seconds, so these are new.
    await expect(page.getByText('Sauce: stir it now.', { exact: true })).toBeAttached()
  })
})

test.describe('a simmer whose phone was locked right after Start', () => {
  const marinara = recipeById('marinara-pasta')
  const OPEN = { logs: pathTo(marinara, []).map((recipe) => ({ recipe: recipe.id, rating: 2 as const })) }

  test('still counts its stirs from the start', async ({ page, kitchen }) => {
    await page.clock.install({ time: SIX_PM })
    await kitchen.open('#/cook/marinara-pasta/6', OPEN)
    await expect(page.locator('.cook-count')).toHaveText(/^Step 6 of/)
    // No check runs between the tap and the jump, as on a phone locked at once.
    await page.clock.pauseAt(SIX_PM.getTime() + 60_000)
    await page.getByRole('button', { name: 'Start 20:00 timer' }).click()
    await page.clock.fastForward('05:01')
    await expect(page.getByRole('button', { name: 'Sauce: stir it, then tap here' })).toBeVisible()
  })
})

test.describe('the timer’s controls', () => {
  test('starting and stopping a timer hands focus to the control that replaces it', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/sheet-pan-sausage/3', SALAD_DONE)
    await page.getByRole('button', { name: 'Start 15:00 timer' }).click()
    await expect(page.getByRole('button', { name: 'Stop timer' })).toBeFocused()
    page.once('dialog', (dialog) => void dialog.accept())
    await page.getByRole('button', { name: 'Stop timer' }).click()
    await expect(page.getByRole('button', { name: 'Start 15:00 timer' })).toBeFocused()
  })

  test('a timer started from its dashed chip hands focus to the chip that counts it down', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/sheet-pan-sausage/3', SALAD_DONE)
    await page.getByRole('link', { name: 'Next step' }).click()
    await page.getByRole('button', { name: 'Potatoes: start 15:00' }).click()
    await expect(page.getByRole('link', { name: /^Potatoes: 1[45]:\d\d$/ })).toBeFocused()
  })
})

test.describe('bought meat', () => {
  const thighs = recipeById('seared-chicken-thighs')
  // Everything up to the thighs cooked well, and the eggs too, which need nothing bought.
  const OPEN = [...pathTo(thighs, []).map((recipe) => recipe.id), 'soft-scrambled-eggs'].map((recipe) => ({ recipe, rating: 2 as const }))
  const SUNDAY = new Date('2026-10-04T17:00:00-05:00')

  test('Done shopping dates the groceries and says when to cook the meat by', async ({ page, kitchen }) => {
    await page.clock.install({ time: SUNDAY })
    await kitchen.open('#/shop', { logs: OPEN, plan: [thighs.id], checks: everything(thighs.id) })
    await page.getByRole('button', { name: 'Done shopping' }).click()
    // The line with a deadline comes first, before what went into the pantry and the kit.
    await expect(page.locator('.shop-done')).toHaveText(
      /^Done shopping\.\s+Seared chicken thighs with roasted broccoli: cook it by Tuesday, or freeze the meat tonight and thaw it in the fridge the night before you cook\./,
      { useInnerText: true },
    )
    expect(kitchen.backend.table('plan_items')).toMatchObject([{ recipe_id: thighs.id, shopped: true, shopped_on: '2026-10-04' }])
    await expect(page.locator('.plan-row').filter({ hasText: 'Seared chicken thighs' })).toContainText('Groceries bought. Cook it by Tuesday')
  })

  test('the menu suggests the meat to cook soonest first, with its day', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-05T17:00:00-05:00') })
    await kitchen.open('./', {
      logs: OPEN,
      // The salad was planned and bought first; the thighs keep only until Tuesday.
      plan: ['chopped-salad', thighs.id],
      shopped: ['chopped-salad', thighs.id],
      shoppedOn: { 'chopped-salad': '2026-10-04', [thighs.id]: '2026-10-04' },
    })
    const tray = page.locator('.tray')
    await expect(tray.getByRole('heading', { name: `Groceries bought: ${thighs.title}` })).toBeVisible()
    await expect(tray.locator('.tray-body')).toContainText('Cook it by tomorrow, while the meat is fresh.')
  })

  test('past the day the meat keeps, the card says so, and can put it back on the list', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-08T17:00:00-05:00') })
    await kitchen.open('./', { logs: OPEN, plan: [thighs.id], shopped: [thighs.id], shoppedOn: { [thighs.id]: '2026-10-04' } })
    const tray = page.locator('.tray')
    await expect(tray.getByRole('heading', { name: `Bought Sunday: ${thighs.title}` })).toBeVisible()
    await expect(tray.locator('.tray-body')).toHaveText(
      'Unless you froze it, the meat is past its days: throw it out and put it back on the list.',
    )
    // No "eat around", and no way to start cooking until the meat is settled.
    await expect(tray.getByRole('link', { name: 'Start cooking' })).toHaveCount(0)
    // Cooking does not lead: the meat may be off.
    await expect(tray.locator('.actions > :not(.busy)').first()).toHaveText('Put it back on the list')
    await tray.getByRole('button', { name: 'Put it back on the list' }).click()
    await expect(tray.getByRole('heading', { name: `On this week’s plan: ${thighs.title}` })).toBeVisible()
    expect(kitchen.backend.table('plan_items')).toMatchObject([{ recipe_id: thighs.id, shopped: false, shopped_on: null }])
  })

  test('“I froze it” takes the day away, and “Moved it to the fridge” gives it a new one from tomorrow', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-08T17:00:00-05:00') })
    await kitchen.open('./', { logs: OPEN, plan: [thighs.id], shopped: [thighs.id], shoppedOn: { [thighs.id]: '2026-10-04' } })
    const tray = page.locator('.tray')
    await tray.getByRole('button', { name: 'I froze it' }).click()
    await expect(tray.getByRole('heading', { name: `In the freezer: ${thighs.title}` })).toBeFocused()
    await expect(tray.locator('.tray-body')).toContainText('The night before you cook it, move the meat to the fridge to thaw.')
    // Frozen meat is not cooked tonight: no way to start until it has thawed.
    await expect(tray.getByRole('link', { name: 'Start cooking' })).toHaveCount(0)
    expect(kitchen.backend.table('plan_items')).toMatchObject([{ recipe_id: thighs.id, shopped: true, shopped_on: null }])
    // Moved to the fridge on Thursday: thawed by Friday, and two days in the fridge from then.
    await tray.getByRole('button', { name: 'Moved it to the fridge' }).click()
    await expect(tray.getByRole('heading', { name: `Thawing in the fridge: ${thighs.title}` })).toBeFocused()
    await expect(tray.locator('.tray-body')).toContainText('Ready to cook tomorrow, and by Sunday.')
    await expect(tray.getByRole('link', { name: 'Start cooking' })).toHaveCount(0)
    expect(kitchen.backend.table('plan_items')).toMatchObject([{ recipe_id: thighs.id, shopped: true, shopped_on: '2026-10-09' }])
  })

  test('meat frozen as Done shopping advised, before its day, can be said to be frozen', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-04T17:00:00-05:00') })
    await kitchen.open('./', { logs: OPEN, plan: [thighs.id], shopped: [thighs.id], shoppedOn: { [thighs.id]: '2026-10-04' } })
    const tray = page.locator('.tray')
    await expect(tray.locator('.actions > :not(.busy)').first()).toHaveText('Start cooking')
    await tray.getByRole('button', { name: 'I froze it' }).click()
    await expect(tray.getByRole('heading', { name: `In the freezer: ${thighs.title}` })).toBeFocused()
  })

  test('a smoked sausage is never asked about: past its two weeks, it is past its days', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-19T17:00:00-05:00') })
    await kitchen.open('./', {
      ...SALAD_DONE,
      plan: ['sheet-pan-sausage'],
      shopped: ['sheet-pan-sausage'],
      shoppedOn: { 'sheet-pan-sausage': '2026-10-04' },
    })
    const tray = page.locator('.tray')
    await expect(tray.getByRole('heading', { name: 'Bought Oct 4: Sheet-pan sausage and vegetables' })).toBeVisible()
    await expect(tray.getByRole('button', { name: 'Still have them' })).toHaveCount(0)
    await expect(tray.locator('.actions > :not(.busy)').first()).toHaveText('Put it back on the list')
  })

  test('meat past its day is not ready tonight, and fresh groceries come first', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-08T17:00:00-05:00') })
    await kitchen.open('./', {
      logs: OPEN,
      plan: [thighs.id, 'sheet-pan-sausage'],
      shopped: [thighs.id, 'sheet-pan-sausage'],
      shoppedOn: { [thighs.id]: '2026-10-04', 'sheet-pan-sausage': '2026-10-04' },
      pantry: everything('soft-scrambled-eggs'),
    })
    // The smoked sausage keeps two weeks: it leads, ahead of the thighs past their day, which are not offered tonight.
    await expect(page.getByRole('heading', { name: 'Groceries bought: Sheet-pan sausage and vegetables' })).toBeVisible()
    const tonight = page.getByRole('region', { name: 'Also ready tonight, with what you have' })
    await expect(tonight.getByRole('link')).toHaveText(['Soft scrambled eggs on toast15 minutes: eat around 5:15 PM'])
  })

  test('groceries bought over a week ago are asked about before cooking leads', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-12T17:00:00-05:00') })
    const salad = recipeById('chopped-salad')
    await kitchen.open('./', { logs: OPEN, plan: [salad.id], shopped: [salad.id], shoppedOn: { [salad.id]: '2026-10-04' } })
    const tray = page.locator('.tray')
    await expect(tray.getByRole('heading', { name: `Bought Oct 4: ${salad.title}` })).toBeVisible()
    await expect(tray.locator('.tray-body')).toContainText('Still have everything it needs?')
    await expect(tray.getByRole('link', { name: 'Start cooking' })).toHaveCount(0)
    await tray.getByRole('button', { name: 'Still have them' }).click()
    await expect(tray.getByRole('heading', { name: `Groceries bought: ${salad.title}` })).toBeVisible()
    await expect(tray.locator('.actions > :not(.busy)').first()).toHaveText('Start cooking')
    expect(kitchen.backend.table('plan_items')).toMatchObject([{ recipe_id: salad.id, shopped: true, shopped_on: '2026-10-12' }])
  })

  test('a bought recipe with meat and no date is taken as frozen ("I froze it")', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { logs: OPEN, plan: [thighs.id], shopped: [thighs.id] })
    await expect(page.locator('.plan-row').filter({ hasText: 'Seared chicken thighs' }).locator('.row-note')).toHaveText(
      'Groceries bought, the meat in the freezer',
    )
  })
})

test.describe('leftovers', () => {
  const WEDNESDAY = new Date('2026-10-07T17:00:00-05:00')

  test('the day after a cook that made more than two servings, the menu says what is left and how to reheat it', async ({ page, kitchen }) => {
    await page.clock.install({ time: WEDNESDAY })
    await kitchen.open('./', { logs: [{ recipe: 'chopped-salad', rating: 2, cookedOn: '2026-10-06' }, { recipe: 'sheet-pan-sausage', rating: 2, cookedOn: '2026-10-06' }] })
    const left = page.getByRole('region', { name: 'Leftovers' })
    // The salad makes two: nothing of it is left.
    await expect(left.getByRole('listitem')).toHaveCount(1)
    await expect(left).toContainText('Sheet-pan sausage and vegetables')
    await expect(left).toContainText('From yesterday. Eat by Saturday.')
    await expect(left).toContainText('reheat in a 400°F oven for about 10 minutes')

    await left.getByRole('button', { name: 'All eaten: Sheet-pan sausage and vegetables' }).click()
    await expect(left).toHaveCount(0)
    // The section went with the last one: focus is on what the menu suggests.
    await expect(page.locator('.tray-title')).toBeFocused()
    await page.reload()
    await expect(page.getByText('Cook this next')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Leftovers' })).toHaveCount(0)
  })

  test('marking a second leftover eaten keeps the first one eaten', async ({ page, kitchen }) => {
    await page.clock.install({ time: WEDNESDAY })
    const chana = recipeById('chana-masala')
    const cooked = pathTo(chana, []).map((recipe) => ({ recipe: recipe.id, rating: 2 as const, cookedOn: '2026-09-01' }))
    await kitchen.open('./', {
      logs: [...cooked, { recipe: 'sheet-pan-sausage', rating: 2, cookedOn: '2026-10-06' }, { recipe: chana.id, rating: 2, cookedOn: '2026-10-06' }],
    })
    const left = page.getByRole('region', { name: 'Leftovers' })
    await expect(left.getByRole('button', { name: /^All eaten/ })).toHaveCount(2)
    await left.getByRole('button', { name: 'All eaten: Sheet-pan sausage and vegetables' }).click()
    await expect(left.getByRole('button', { name: 'All eaten: Sheet-pan sausage and vegetables' })).toHaveCount(0)
    await expect(left.getByRole('heading', { name: 'Leftovers' })).toBeFocused()
    await left.getByRole('button', { name: `All eaten: ${chana.title}` }).click()
    await expect(left).toHaveCount(0)
    await page.reload()
    await expect(page.getByText('Cook this next')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Leftovers' })).toHaveCount(0)
  })

  test('leftover rice points to egg fried rice, from the step after the rice', async ({ page, kitchen }) => {
    await page.clock.install({ time: WEDNESDAY })
    const chana = recipeById('chana-masala')
    const friedRice = recipeById('egg-fried-rice')
    const cooked = [...new Set([...pathTo(chana, []), ...pathTo(friedRice, [])].map((recipe) => recipe.id))]
    await kitchen.open('./', {
      logs: [...cooked.map((recipe) => ({ recipe, rating: 2 as const, cookedOn: '2026-09-01' })), { recipe: chana.id, rating: 2, cookedOn: '2026-10-06' }],
    })
    const left = page.getByRole('region', { name: 'Leftovers' })
    await left.getByRole('link', { name: 'make egg fried rice with it, from step 3' }).click()
    await expect(page.locator('.cook-count')).toHaveText(/^Step 3 of/)
    // The rice is already cold: cook mode does not offer the chilling timer of a step this cook never saw.
    await expect(page.getByRole('button', { name: /: start \d/ })).toHaveCount(0)
  })

  test('the recipe page says how to keep and reheat what is left, when there is some', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/sheet-pan-sausage', SALAD_DONE)
    await expect(page.getByRole('heading', { name: 'Leftovers' })).toBeVisible()
    await expect(page.getByText(/^It makes 3 servings\. What is left keeps 4 days in a lidded container in the fridge\./)).toBeVisible()
    await page.goto('#/recipe/chopped-salad')
    await expect(page.getByRole('heading', { name: 'Chopped salad with lemon vinaigrette' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Leftovers' })).toHaveCount(0)
  })
})

test.describe('a timer that is up', () => {
  test('says what to do, under its clock and beside its chip on another step, and aloud', async ({ page, kitchen }) => {
    const potatoes = recipeById('sheet-pan-sausage')
      .content.steps.flatMap(({ timer }) => (timer === null ? [] : [timer]))
      .find(({ label }) => label === 'Potatoes')
    if (potatoes === undefined) throw new Error('The sheet pan has no Potatoes timer')
    await page.clock.install({ time: SIX_PM })
    await kitchen.open('#/cook/sheet-pan-sausage/3', SALAD_DONE)
    await expect(page.locator('.cook-count')).toHaveText(/^Step 3 of/)
    await page.getByRole('button', { name: `Start ${potatoes.seconds / 60}:00 timer` }).click()
    await page.getByRole('link', { name: 'Next step' }).click()
    await expect(page.locator('.cook-count')).toHaveText(/^Step 4 of/)
    await page.clock.fastForward(`${potatoes.seconds / 60}:01`)
    await expect(page.locator('.timer-line .timer-done')).toHaveText(potatoes.done)
    await expect(page.getByText(`Potatoes: time is up. ${potatoes.done}`, { exact: true })).toBeAttached()
    await page.getByRole('link', { name: 'Potatoes: time is up' }).click()
    await expect(page.locator('.timer .timer-done')).toHaveText(potatoes.done)
  })
})

test.describe('the cook in progress, again', () => {
  test('a second cook of a dish the same day still comes back to its step', async ({ page, kitchen }) => {
    await page.clock.install({ time: SIX_PM })
    await kitchen.open('#/cook/soft-scrambled-eggs/2', { logs: [{ recipe: 'soft-scrambled-eggs', rating: 1, cookedOn: '2026-10-09' }] })
    await expect(page.locator('.cook-count')).toHaveText(/^Step 2 of/)
    await page.goto('./')
    await expect(page.getByRole('region', { name: 'The cook in progress' })).toContainText('step 2 of')
  })

  test('logging from the recipe page mid-cook asks before it stops a running timer', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/sheet-pan-sausage/3', SALAD_DONE)
    await page.getByRole('button', { name: /^Start .* timer$/ }).click()
    await page.goto('#/cook/sheet-pan-sausage/log')
    await page.getByRole('radio', { name: /^Decent/ }).check()
    const asked: string[] = []
    page.once('dialog', (dialog) => {
      asked.push(dialog.message())
      void dialog.dismiss()
    })
    await page.getByRole('button', { name: 'Save this cook' }).click()
    expect(asked).toEqual(['A timer is still running. Stop it and log the cook?'])
    await expect(page.getByRole('heading', { name: 'How did it go?' })).toBeVisible()
    // Nothing saved: the seed's one cook is all the log has.
    expect(kitchen.backend.table('cook_logs')).toHaveLength(1)
  })
})

test.describe('allergens', () => {
  test('a recipe page says which it contains, worked out from the ingredients', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/soft-scrambled-eggs', FRESH)
    await expect(page.getByText(/^Contains milk, egg.* Products vary: check the labels\.$/)).toBeVisible()
  })
})
