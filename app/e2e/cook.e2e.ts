import {
  cookNotice,
  cookThrough,
  expect,
  FRESH,
  menuRow,
  readTheLastStep,
  noticeDish,
  noticeFigures,
  noticeLines,
  rateAndSave,
  SALAD_DONE,
  test,
} from './kitchen'

// An evening cook in Wausau. In UTC it is already October 4, which is why the
// client sends its own date (locked decision 10).
const EVENING = new Date('2026-10-03T21:30:00-05:00')

test.describe('the menu', () => {
  test('starts with the eggs up next (the salad is a side), two ready plates and everything else locked', async ({ page, kitchen }) => {
    await kitchen.open('./', FRESH)
    await expect(page.getByRole('heading', { name: 'Cook this next: Soft scrambled eggs on toast' })).toBeVisible()
    await expect(page.locator('.row-ready')).toHaveCount(2)
    await expect(menuRow(page, /Grilled cheese/)).toContainText('Needs heat control')
    await expect(page.getByText('$0.00')).toBeVisible()
    // Nothing checked off in the kit yet: one pointer, not "25 things to get".
    await expect(page.getByRole('link', { name: 'Check your kit' })).toHaveCount(1)
    await expect(page.getByText(/things to get/)).toHaveCount(0)
  })

  test('opens a recipe with its cost, the ordering price and the pairing', async ({ page, kitchen }) => {
    await kitchen.open('./', FRESH)
    await menuRow(page, /Chopped salad/).click()
    await expect(page.getByRole('heading', { name: 'Chopped salad with lemon vinaigrette' })).toBeVisible()
    await expect(page.getByText('Cooking it')).toBeVisible()
    await expect(page.getByText('Greek salad')).toBeVisible()
    await expect(page.getByText('Sauvignon Blanc')).toBeVisible()
    await expect(page.getByText('Match acid with acid.')).toBeVisible()
  })
})

test.describe('cooking and logging', () => {
  test('cooks the salad start to finish, logs it, and shows what it earned', async ({ page, kitchen }) => {
    await page.clock.install({ time: EVENING })
    await kitchen.open('#/recipe/chopped-salad', FRESH)

    await page.getByRole('link', { name: 'Start cooking' }).click()
    await expect(page.getByRole('heading', { name: 'Get everything out before you turn anything on.' })).toBeVisible()
    await expect(page.getByText('Before you start')).toBeVisible()
    const steps = await cookThrough(page)
    expect(steps).toBe(8)

    // Not ready until a rating is picked, and says so without losing focus.
    await expect(page.getByRole('button', { name: 'Save this cook' })).toHaveAttribute('aria-disabled', 'true')
    await rateAndSave(page, 'Decent', 'More lemon next time.')

    // Plated: the dish and its rating, what the cooking did, the figures, what opened, and last the kit.
    await expect(noticeDish(page)).toHaveText('Chopped salad with lemon vinaigrette: Decent')
    await expect(noticeLines(page)).toHaveText([
      'Learned knife basics and seasoning to taste.',
      'You cooked with 8 things not checked off in your kit. Add them to your kit',
    ])
    await expect(noticeFigures(page)).toHaveText(['+180', '2', '$16.76'])
    await expect(cookNotice(page).getByRole('list', { name: 'Now ready to cook' }).getByRole('link')).toHaveText([
      'Sheet-pan sausage and vegetables',
    ])
    // Focus is on what the cook earned, so a screen reader reads it first.
    await expect(cookNotice(page)).toBeFocused()
    // The tools the cook plainly owns now go into the kit in one tap.
    await page.getByRole('button', { name: 'Add them to your kit' }).click()
    await expect(page.getByText('Added 8 things to your kit.')).toBeFocused()
    expect(kitchen.backend.table('kit_items')).toHaveLength(8)
    await expect(cookNotice(page).getByRole('img', { name: 'First cook badge' })).toBeVisible()
    await expect(page.getByRole('link', { name: /Remy/ })).toContainText('Level 2 dishwasher')
    await expect(page.locator('.kept')).toHaveText('$16.76 kept by cooking')
    // The yolk lands on the plate just cooked, at the top of the notice where the cook is looking, and only there.
    await expect(page.locator('.plate-celebrate')).toHaveCount(1)
    await expect(cookNotice(page).locator('.notice-cooked .plate-celebrate')).toHaveCount(1)
    // What unlocked is linked from the notice, and ready on the menu.
    await expect(cookNotice(page).getByRole('link', { name: 'Sheet-pan sausage and vegetables' })).toBeVisible()
    await expect(page.locator('a.row').filter({ hasText: 'Sheet-pan sausage' })).toContainText('Teaches roasting')

    expect(kitchen.backend.table('cook_logs')).toMatchObject([
      { recipe_id: 'chopped-salad', rating: 2, notes: 'More lemon next time.', cooked_on: '2026-10-03' },
    ])
  })

  test('Back from the menu lands on the last step, never the log form', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/chopped-salad', FRESH)
    await page.getByRole('link', { name: 'Start cooking' }).click()
    await cookThrough(page)
    await rateAndSave(page, 'Decent')
    await expect(noticeDish(page)).toHaveText('Chopped salad with lemon vinaigrette: Decent')
    await page.goBack()
    await expect(page.getByText('Step 8 of 8')).toBeVisible()
    expect(kitchen.backend.table('cook_logs')).toHaveLength(1)
  })

  test('a double tap on Next step cannot skip the last step, and the log form has a way back to it', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/chopped-salad/7', FRESH)
    // Two taps in the same place: the second lands where "Finish and log it" has just appeared.
    await page.getByRole('link', { name: 'Next step' }).click()
    await page.getByRole('link', { name: 'Finish and log it' }).click()
    await expect(page.getByText('Step 8 of 8')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'How did it go?' })).toHaveCount(0)
    // Read, then tapped: on to the form, which keeps the way back to the step.
    await readTheLastStep(page)
    await page.getByRole('link', { name: 'Finish and log it' }).click()
    await expect(page.getByRole('heading', { name: 'How did it go?' })).toBeVisible()
    await page.getByRole('link', { name: 'Back to step 8' }).click()
    await expect(page.getByText('Step 8 of 8')).toBeVisible()
    // Logged from the recipe page, with no cook mode behind it, there is no step to go back to.
    await page.getByRole('link', { name: 'Leave cook mode' }).click()
    await page.getByRole('link', { name: 'Log a cook' }).click()
    await expect(page.getByRole('heading', { name: 'How did it go?' })).toBeVisible()
    await expect(page.getByRole('link', { name: /^Back to step/ })).toHaveCount(0)
  })

  test('the notice goes once you leave the menu', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/chopped-salad/log', FRESH)
    await rateAndSave(page, 'Decent')
    await expect(cookNotice(page)).toBeVisible()
    await page.getByRole('link', { name: /Remy/ }).click()
    await page.getByRole('link', { name: 'Menu' }).click()
    await expect(cookNotice(page)).toHaveCount(0)
    await expect(page.locator('.plate-celebrate')).toHaveCount(0)
  })

  test('a rough cook counts as cooked but teaches and unlocks nothing', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/soft-scrambled-eggs/log', FRESH)
    await rateAndSave(page, 'Rough')
    await expect(noticeDish(page)).toHaveText('Soft scrambled eggs on toast: Rough')
    await expect(noticeLines(page)).toHaveText([
      'Cook it again at Decent or better to learn heat control.',
      'You cooked with 8 things not checked off in your kit. Add them to your kit',
    ])
    await expect(noticeFigures(page)).toHaveText(['+10', '$17.12'])
    // The menu row says what a Decent cook would do.
    await expect(menuRow(page, /Soft scrambled eggs/)).toContainText('Rough so far. A Decent cook teaches heat control')
    await expect(menuRow(page, /Grilled cheese/)).toContainText('Needs heat control')
  })

  test('a cook can be logged from the recipe page, for another day', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-01-20T18:00:00-06:00') })
    await kitchen.open('#/recipe/chopped-salad')
    await page.getByRole('link', { name: 'Log a cook' }).click()
    await expect(page.getByRole('heading', { name: 'How did it go?' })).toBeVisible()
    await page.getByLabel('Cooked on').fill('2026-01-15')
    await rateAndSave(page, 'Decent')
    await expect(page.getByText('Cook this next')).toBeVisible()
    expect(kitchen.backend.table('cook_logs')).toMatchObject([{ recipe_id: 'chopped-salad', cooked_on: '2026-01-15', rating: 2 }])
  })

  test('the last note comes back on the recipe page and before cooking', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/chopped-salad', {
      logs: [
        { recipe: 'chopped-salad', rating: 1, notes: 'Too much onion.', cookedOn: '2026-09-20' },
        { recipe: 'chopped-salad', rating: 2, notes: 'Slice the onion thinner.', cookedOn: '2026-09-27' },
      ],
    })
    await expect(page.getByText('Last time you wrote: “Slice the onion thinner.”')).toBeVisible()
    await page.getByRole('link', { name: 'Start cooking' }).click()
    await expect(page.getByText('Before you start')).toBeVisible()
    await expect(page.getByText('Last time you wrote: “Slice the onion thinner.”')).toBeVisible()
  })

  test('a failed save says why and lets the cook try again', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/chopped-salad/log', FRESH)
    kitchen.backend.failNext('cook_logs', 'POST', 'the database is asleep')
    await rateAndSave(page, 'Nailed it')
    await expect(page.getByRole('alert')).toHaveText('Could not save this cook: the database is asleep')
    expect(kitchen.backend.table('cook_logs')).toHaveLength(0)
    await page.getByRole('button', { name: 'Save this cook' }).click()
    await expect(noticeDish(page)).toHaveText('Chopped salad with lemon vinaigrette: Nailed it')
    expect(kitchen.backend.table('cook_logs')).toHaveLength(1)
  })

  test('a save whose answer is lost on weak signal is not logged twice when tried again', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/chopped-salad/log', FRESH)
    kitchen.backend.loseNextAnswer('cook_logs', 'POST')
    await rateAndSave(page, 'Decent')
    await expect(page.getByRole('alert')).toContainText('Could not save this cook')
    // The first try landed; only its answer was lost.
    expect(kitchen.backend.table('cook_logs')).toHaveLength(1)
    await page.getByRole('button', { name: 'Save this cook' }).click()
    await expect(noticeDish(page)).toHaveText('Chopped salad with lemon vinaigrette: Decent')
    expect(kitchen.backend.table('cook_logs')).toHaveLength(1)
  })

  test('a cook cannot be dated after today, even where the phone ignores the date limit', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/chopped-salad/log', FRESH)
    await page.getByLabel('Cooked on').evaluate((input) => input.removeAttribute('max'))
    await page.getByLabel('Cooked on').fill('2099-01-01')
    await rateAndSave(page, 'Decent')
    await expect(page.getByRole('alert')).toHaveText('A cook cannot be dated after today.')
    expect(kitchen.backend.table('cook_logs')).toEqual([])
  })

  test('the log form says what the rating decides', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/chopped-salad/log', FRESH)
    await expect(page.getByText('Decent or better teaches knife basics and seasoning to taste.')).toBeVisible()
  })

  test('cook mode shows what comes next', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/sheet-pan-sausage/2', SALAD_DONE)
    await expect(page.getByText('Next: Roast the potatoes on their own.')).toBeVisible()
    await page.goto('#/cook/sheet-pan-sausage/8')
    await expect(page.getByText('Next: log how it went.')).toBeVisible()
  })
})
