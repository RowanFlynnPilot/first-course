import { RECIPES, recipeById } from '../src/curriculum/recipes'
import { pathTo } from '../src/lib/progress'
import { expect, FRESH, SALAD_DONE, test } from './kitchen'

/** Everything the salad uses: a cart with all of it checked off covers the salad. */
const SALAD = recipeById('chopped-salad').content.ingredients.map((line) => line.ingredientId)

// Knowing the next move, and keeping your place: the fourth review's
// walkthrough as a beginner, with a keyboard and a screen reader in mind.

test.describe('the next move', () => {
  test('a locked recipe names the whole way there', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/chicken-pan-sauce', FRESH)
    const locked = page.locator('.notice').filter({ hasText: /^Locked\./ })
    await expect(locked).toContainText('Learn searing and judging doneness from Seared chicken thighs with roasted broccoli.')
    await expect(locked).toContainText('The way there, each cooked at Decent or better, then this:')
    // One recipe a row, in the order to cook them, the last being the one that teaches what is missing.
    const way = locked.getByRole('list', { name: /^The way there/ }).getByRole('link')
    await expect(way.filter({ hasText: 'Chopped salad with lemon vinaigrette' })).toHaveCount(1)
    await expect(way.last()).toHaveText('Seared chicken thighs with roasted broccoli')
  })

  test('a fresh menu suggests planning first, then shopping', async ({ page, kitchen }) => {
    await kitchen.open('./', FRESH)
    const tray = page.locator('.tray')
    await expect(page.getByRole('heading', { name: 'Cook this next: Soft scrambled eggs on toast' })).toBeVisible()
    await expect(tray.locator('.actions > :not(.busy)').first()).toHaveText('Add to this week')
    await tray.getByRole('button', { name: 'Add to this week' }).click()
    await expect(tray.getByRole('link', { name: 'Shop for it' })).toBeFocused()
    await expect(page.getByRole('heading', { name: 'On this week’s plan: Soft scrambled eggs on toast' })).toBeVisible()
    await tray.getByRole('link', { name: 'Shop for it' }).click()
    await expect(page.getByRole('heading', { name: 'This week', exact: true })).toBeVisible()
  })

  test('after Done shopping, the way back to cook', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { plan: ['chopped-salad'], checks: SALAD })
    await page.getByRole('button', { name: 'Done shopping' }).click()
    await page.getByRole('link', { name: 'Go to the menu to cook' }).click()
    await expect(page.getByText('Groceries bought')).toBeVisible()
  })

  test('the kit leads to the pantry, and the pantry to the week', async ({ page, kitchen }) => {
    await kitchen.open('#/kit', FRESH)
    await page.getByRole('link', { name: 'Next: your pantry' }).click()
    await expect(page.getByRole('heading', { name: 'Your pantry' })).toBeVisible()
    await page.getByRole('link', { name: 'Next: plan this week' }).click()
    await expect(page.getByRole('heading', { name: 'This week', exact: true })).toBeVisible()
  })

  test('the pantry asks about week one’s staples first, filed like the kit', async ({ page, kitchen }) => {
    await kitchen.open('#/pantry', FRESH)
    const start = page.locator('section').filter({ has: page.getByRole('heading', { name: 'To start' }) })
    await expect(start.getByRole('checkbox', { name: /Kosher salt/ })).toBeVisible()
    await expect(start.getByRole('checkbox', { name: /curry paste/i })).toHaveCount(0)
    await expect(page.getByRole('checkbox', { name: /curry paste/i })).toBeVisible()
  })

  test('the recipe page says what “you keep” counts, and what the dish counts toward', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/chopped-salad', FRESH)
    // Above the title, only the course: what good cooks count toward waits under "Your cooks", once there are some.
    await expect(page.locator('.recipe-head .row-note')).toHaveText('First course')
    await expect(page.getByText(/count toward the chef’s extras/)).toHaveCount(0)
    await expect(page.locator('.tab-kept')).toContainText('For 2 servings')
    await page.goto('#/recipe/soft-scrambled-eggs')
    await expect(page.locator('.tab-kept')).toContainText('For 1 serving')
  })

  test('the recipe page carries the whys, so reading ahead teaches as cook mode does', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/chopped-salad', FRESH)
    const method = page.locator('ol.method')
    await expect(method.getByText('Why.')).toHaveCount(7)
    await expect(method).toContainText('Why. Salt dissolves in lemon juice but not in oil, so it goes in first.')
  })

  test('adding to the week says it is saving until the write lands', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/chopped-salad', FRESH)
    const release = kitchen.backend.holdNext('plan_items', 'POST')
    await page.getByRole('button', { name: 'Add to this week' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Saving…' })).toBeVisible()
    release()
    await expect(page.getByRole('button', { name: 'Take off this week' })).toBeVisible()
    await expect(page.getByText('Saving…')).toHaveCount(0)
  })

  test('the menu rests a dish cooked well in the last week, and suggests something else', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-03T18:00:00-05:00') })
    // Everything cooked once, a month ago; the salad again yesterday. The salad leads the menu, so without the rest it
    // would be tonight's suggestion too.
    const once = RECIPES.map((recipe) => ({ recipe: recipe.id, rating: 2 as const, cookedOn: '2026-09-01' }))
    await kitchen.open('./', { logs: [...once, { recipe: 'chopped-salad', rating: 2, cookedOn: '2026-10-02' }] })
    await expect(page.getByRole('heading', { name: 'Cook this again: Soft scrambled eggs on toast' })).toBeVisible()
  })

  test('a Rough cook skips the rest: it comes back the next day', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-03T18:00:00-05:00') })
    await kitchen.open('./', { logs: [{ recipe: 'chopped-salad', rating: 1, cookedOn: '2026-10-02' }] })
    // The skill is not learned yet, so the salad is still the way on.
    await expect(page.getByRole('heading', { name: 'Cook this again: Chopped salad with lemon vinaigrette' })).toBeVisible()
  })

  test('once a dish of the usual is in reach, the menu suggests it first', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-03T18:00:00-05:00') })
    const burger = recipeById('double-smash-burger')
    await kitchen.open('./', { logs: pathTo(burger, []).map((recipe) => ({ recipe: recipe.id, rating: 2 as const })) })
    await expect(page.getByRole('heading', { name: 'Cook this next: Double smash burger with oven fries' })).toBeVisible()
  })

  test('with everything mastered, the menu still has a suggestion, and This week still has recipes', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-30T18:00:00-05:00') })
    const everything = RECIPES.flatMap((recipe) => [2, 2, 3].map((rating) => ({ recipe: recipe.id, rating: rating as 2 | 3 })))
    await kitchen.open('./', { logs: everything })
    await expect(page.locator('.tray-body')).toContainText('Mastered, and not cooked since')
    await expect(page.getByText('What you used to order. You have mastered every one of them.')).toBeVisible()
    await page.getByRole('link', { name: 'This week' }).click()
    await expect(page.getByRole('button', { name: /^Add .* to this week$/ })).toHaveCount(4)
  })

  test('This week offers at most four recipes to add', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', {
      logs: [
        { recipe: 'chopped-salad', rating: 2 },
        { recipe: 'soft-scrambled-eggs', rating: 2 },
      ],
    })
    await expect(page.getByRole('button', { name: /^Add .* to this week$/ })).toHaveCount(4)
  })
})

test.describe('cook mode', () => {
  test('a timer passed by without starting waits as a chip that starts it', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/sheet-pan-sausage/3', SALAD_DONE)
    await expect(page.getByRole('button', { name: 'Start 15:00 timer' })).toBeVisible()
    await page.getByRole('link', { name: 'Next step' }).click()
    const chip = page.getByRole('button', { name: 'Potatoes: start 15:00' })
    await expect(chip).toBeVisible()
    await chip.click()
    await expect(page.getByRole('link', { name: /^Potatoes: 1[45]:\d\d$/ })).toBeVisible()
    await expect(chip).toHaveCount(0)
  })

  test('a skipped timer is offered on the next step only, so judging by eye is not nagged', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/sheet-pan-sausage/3', SALAD_DONE)
    await page.getByRole('link', { name: 'Next step' }).click()
    await expect(page.getByRole('button', { name: 'Potatoes: start 15:00' })).toBeVisible()
    await page.getByRole('link', { name: 'Next step' }).click()
    await expect(page.getByText(/^Step 5 of /)).toBeVisible()
    await expect(page.getByRole('button', { name: /^Potatoes: start/ })).toHaveCount(0)
  })

  test('a timer stopped on purpose does not come back as one to start', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/sheet-pan-sausage/3', SALAD_DONE)
    await page.getByRole('button', { name: 'Start 15:00 timer' }).click()
    page.once('dialog', (dialog) => void dialog.accept())
    await page.getByRole('button', { name: 'Stop timer' }).click()
    await page.getByRole('link', { name: 'Next step' }).click()
    await expect(page.getByText(/^Step 4 of /)).toBeVisible()
    await expect(page.locator('.timer-strip')).toHaveCount(0)
  })
})

test.describe('keeping your place', () => {
  test('correcting a price puts the cursor in it, and Cancel comes back to the price', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { plan: ['chopped-salad'] })
    const price = page.getByRole('button', { name: /correct the price of lemon/i })
    await price.click()
    await expect(page.getByLabel(/Lemon/)).toBeFocused()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(price).toBeFocused()
  })

  test('adding a recipe from Ready to cook moves focus to it on the plan', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', FRESH)
    await page.getByRole('button', { name: 'Add Chopped salad with lemon vinaigrette to this week' }).click()
    await expect(page.getByRole('link', { name: 'Chopped salad with lemon vinaigrette' })).toBeFocused()
    await page.getByRole('button', { name: 'Take off: Chopped salad with lemon vinaigrette' }).click()
    await expect(page.getByRole('heading', { name: 'The plan' })).toBeFocused()
  })

  test('“I have all of these” leaves focus on what replaced it', async ({ page, kitchen }) => {
    await kitchen.open('#/kit', FRESH)
    page.once('dialog', (dialog) => void dialog.accept())
    await page.getByRole('button', { name: 'I have all of these' }).first().click()
    await expect(page.getByText('You have all of it.').first()).toBeFocused()
  })

  test('the sign-in screen names each form, and switching moves focus to it', async ({ page, kitchen }) => {
    await kitchen.open('./', { signedIn: false })
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await page.getByRole('button', { name: 'New here? Create an account' }).click()
    await expect(page.getByRole('heading', { name: 'Create an account' })).toBeFocused()
    await page.getByRole('button', { name: 'Have an account? Sign in' }).click()
    await page.getByRole('button', { name: 'Forgot your password?' }).click()
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeFocused()
  })
})

test.describe('limits and the page itself', () => {
  test('a price over $1,000 is refused in plain words', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { plan: ['chopped-salad'] })
    await page.getByRole('button', { name: /correct the price of lemon/i }).click()
    await page.getByLabel(/Lemon/).fill('1500')
    await page.getByRole('button', { name: 'Save price' }).click()
    await expect(page.getByRole('alert')).toHaveText('That is more than $1,000. Enter the price of one package, like 3.49.')
    expect(kitchen.backend.table('price_overrides')).toEqual([])
  })

  test('notes stop at 2,000 characters, as the database does', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/chopped-salad/log', FRESH)
    await expect(page.getByLabel('One thing to do differently next time')).toHaveAttribute('maxlength', '2000')
  })

  test('a recipe page with cooks links to them from the top', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/chopped-salad', {
      logs: [
        { recipe: 'chopped-salad', rating: 2, cookedOn: '2026-09-20' },
        // Logged later, for an earlier day: listed by the day it was cooked.
        { recipe: 'chopped-salad', rating: 3, cookedOn: '2026-09-10' },
      ],
    })
    await page.getByRole('button', { name: '2 cooks, last Sep 20, 2026' }).click()
    await expect(page.getByRole('heading', { name: 'Your cooks' })).toBeFocused()
    await expect(page.locator('.history .row-title')).toHaveText([/^Decent, Sep 20, 2026/, /^Nailed it, Sep 10, 2026/])
  })

  test('the page carries a content security policy that allows only itself and Supabase', async ({ page, kitchen }) => {
    await kitchen.open('./', FRESH)
    const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')
    expect(policy).toContain("script-src 'self'")
    expect(policy).toContain("connect-src 'self' https://e2e.supabase.test")
  })
})

