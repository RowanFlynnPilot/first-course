import type { Route } from '@playwright/test'
import { INGREDIENTS } from '../src/curriculum/ingredients'
import { recipeById } from '../src/curriculum/recipes'
import { pathTo } from '../src/lib/progress'
import { expect, FRESH, phoneChecks, rateAndSave, SALAD_DONE, test } from './kitchen'

/** Everything the salad uses: a cart with all of it checked off covers the salad. */
const SALAD = recipeById('chopped-salad').content.ingredients.map((line) => line.ingredientId)

// The sheet pan's grocery list at the estimates in ingredients.ts, one whole
// package each: sausage 4.49, potatoes 3.99, broccoli 1.99, pepper 1.29, red
// onion 1.29, olive oil 8.99, kosher salt 4.49, black pepper 3.99.
const SHEET_PAN_CHECKOUT = '$30.52'

test.describe('this week: the plan and the grocery list', () => {
  test('adds a recipe to the week, shops for it, corrects a price and finishes', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/sheet-pan-sausage', SALAD_DONE)
    await page.getByRole('button', { name: 'Add to this week' }).click()
    await expect(page.getByRole('button', { name: 'Take off this week' })).toBeVisible()
    expect(kitchen.backend.table('plan_items')).toMatchObject([{ recipe_id: 'sheet-pan-sausage' }])

    await page.getByRole('link', { name: 'Menu' }).click()
    await page.getByRole('link', { name: 'This week (1)' }).click()
    await expect(page.getByRole('heading', { name: 'This week', level: 1 })).toBeVisible()
    // The kit the plan still needs is on the list too, last.
    await expect(page.getByRole('heading', { level: 3 })).toHaveText(['Produce', 'Meat', 'Pantry', 'Kit'])
    const total = page.locator('.tab-kept dd')
    await expect(total).toHaveText(SHEET_PAN_CHECKOUT)

    // Check something off: kept on the phone, through a reload, with nothing sent.
    await page.getByRole('checkbox', { name: /smoked sausage/ }).click()
    await expect(page.getByRole('checkbox', { name: /smoked sausage/ })).toBeChecked()
    expect(await phoneChecks(page)).toEqual(['kielbasa'])
    await page.reload()
    await expect(page.getByRole('checkbox', { name: /smoked sausage/ })).toBeChecked()

    // Correct a price, then go back to the estimate.
    await page.getByRole('button', { name: 'Correct the price of Extra-virgin olive oil' }).click()
    await page.getByLabel(/Extra-virgin olive oil/).fill('7.49')
    await page.getByRole('button', { name: 'Save price' }).click()
    await expect(total).toHaveText('$29.02')
    expect(kitchen.backend.table('price_overrides')).toMatchObject([{ ingredient_id: 'olive-oil', price_cents: 749 }])
    await page.getByRole('button', { name: 'Correct the price of Extra-virgin olive oil' }).click()
    await page.getByRole('button', { name: /Go back to the estimate/ }).click()
    await expect(total).toHaveText(SHEET_PAN_CHECKOUT)
    expect(kitchen.backend.table('price_overrides')).toEqual([])

    // Finish with two staples in the cart; the rest are not checked off.
    await page.getByRole('checkbox', { name: /Extra-virgin olive oil/ }).click()
    await expect(page.getByRole('checkbox', { name: /Extra-virgin olive oil/ })).toBeChecked()
    await page.getByRole('checkbox', { name: /Kosher salt/ }).click()
    await expect(page.getByRole('checkbox', { name: /Kosher salt/ })).toBeChecked()
    await expect(page.getByText('3 of 8 things in the cart.')).toBeVisible()
    const asked: string[] = []
    page.once('dialog', (dialog) => {
      asked.push(dialog.message())
      void dialog.accept()
    })
    await page.getByRole('button', { name: 'Done shopping' }).click()
    await expect(page.locator('.shop-done')).toHaveText(
      // Nothing was bought to cook, so no way to the menu to cook it.
      'Done shopping. Into your pantry: extra-virgin olive oil and kosher salt. Sheet-pan sausage and vegetables stays on the list for what you did not check off.',
      { useInnerText: true },
    )
    // The confirm names what was not bought, and that its recipe stays on the list.
    expect(asked).toHaveLength(1)
    expect(asked[0]).toMatch(/^Not checked off: .*red onion.*\. Sheet-pan sausage and vegetables stays on the list for them\. Finish shopping\?$/)
    // The staples went into the pantry, but the recipe is not bought: the store may have been out.
    expect(kitchen.backend.table('plan_items')).toMatchObject([{ recipe_id: 'sheet-pan-sausage', shopped: false }])
    expect(kitchen.backend.table('pantry_items').map((row) => row.ingredient_id).sort()).toEqual(['kosher-salt', 'olive-oil'])
    // The sausage stays checked off; the rest is still to buy.
    await expect(page.getByRole('checkbox', { name: /smoked sausage/ })).toBeChecked()
    expect(await phoneChecks(page)).toEqual(['kielbasa'])

    // Everything else, then Done shopping again: no question, and the recipe is bought.
    const unchecked = page.getByRole('checkbox', { checked: false })
    while ((await unchecked.count()) > 0) await unchecked.first().click()
    await page.getByRole('button', { name: 'Done shopping' }).click()
    await expect(page.locator('.shop-done')).toHaveText('Done shopping. Into your pantry: black pepper. Go to the menu to cook', { useInnerText: true })
    expect(asked).toHaveLength(1)
    expect(kitchen.backend.table('plan_items')).toMatchObject([{ recipe_id: 'sheet-pan-sausage', shopped: true }])
    expect(await phoneChecks(page)).toEqual([])
    await expect(page.getByText('Groceries bought')).toBeVisible()
    await expect(page.getByText(/^Everything on the plan is bought\./)).toBeVisible()
    await expect(page.getByRole('checkbox')).toHaveCount(0)

    // Cooking it takes it off the plan.
    await page.getByRole('link', { name: 'Sheet-pan sausage and vegetables' }).click()
    await page.getByRole('link', { name: 'Log a cook' }).click()
    await rateAndSave(page, 'Decent')
    await expect(page.getByRole('link', { name: 'This week', exact: true })).toBeVisible()
    expect(kitchen.backend.table('plan_items')).toEqual([])

    // Next week, the staples stay off the list.
    await page.goto('#/recipe/sheet-pan-sausage')
    await page.getByRole('button', { name: 'Add to this week' }).click()
    await page.getByRole('link', { name: 'this week’s plan' }).click()
    await expect(page.getByText(/^Left off because your pantry has them\./)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Put it on the list: extra-virgin olive oil' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Put it on the list: kosher salt' })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: /Kosher salt/ })).toHaveCount(0)
  })

  test('a recipe added after shopping gets a list of only what it needs', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', {
      logs: [{ recipe: 'soft-scrambled-eggs', rating: 2 }],
      plan: ['chopped-salad', 'grilled-cheese'],
      shopped: ['chopped-salad'],
    })
    await expect(page.getByText('Groceries bought')).toHaveCount(1)
    await expect(page.getByRole('checkbox', { name: /Sharp cheddar/ })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: /Lemon/ })).toHaveCount(0)
  })

  test('the menu suggests what is on this week’s plan first', async ({ page, kitchen }) => {
    await kitchen.open('./', { ...FRESH, plan: ['soft-scrambled-eggs'] })
    const tray = page.locator('.tray')
    await expect(tray.getByText('On this week’s plan')).toBeVisible()
    await expect(tray.getByRole('heading', { name: 'Soft scrambled eggs on toast' })).toBeVisible()
  })

  test('the menu suggests a planned recipe with its groceries bought before one without', async ({ page, kitchen }) => {
    await kitchen.open('./', { plan: ['soft-scrambled-eggs', 'chopped-salad'], shopped: ['chopped-salad'] })
    const tray = page.locator('.tray')
    await expect(tray.getByText('Groceries bought')).toBeVisible()
    await expect(tray.getByRole('heading', { name: 'Soft scrambled eggs on toast' })).toHaveCount(0)
    await expect(tray.getByRole('heading', { name: 'Chopped salad with lemon vinaigrette' })).toBeVisible()
  })

  test('ticks left from a shop that never finished do not carry into a new list', async ({ page, kitchen }) => {
    // Lemon was ticked for a salad since cooked, without "Done shopping".
    await kitchen.open('#/recipe/chopped-salad', { checks: ['lemon', 'feta'] })
    await page.getByRole('button', { name: 'Add to this week' }).click()
    await expect(page.getByRole('button', { name: 'Take off this week' })).toBeVisible()
    expect(await phoneChecks(page)).toEqual([])
    await page.getByRole('link', { name: 'this week’s plan' }).click()
    await expect(page.getByRole('checkbox', { name: /Lemon/ })).not.toBeChecked()
  })

  test('clearing old ticks leaves the ones the list still shows', async ({ page, kitchen }) => {
    // Butter is on the eggs' list; lemon is left from a salad since cooked.
    await kitchen.open('#/recipe/chopped-salad', { plan: ['soft-scrambled-eggs'], checks: ['butter', 'lemon'] })
    await page.getByRole('button', { name: 'Add to this week' }).click()
    await expect(page.getByRole('button', { name: 'Take off this week' })).toBeVisible()
    expect(await phoneChecks(page)).toEqual(['butter'])
  })

  test('with everything in the cart, the list says to finish', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', {
      logs: [{ recipe: 'soft-scrambled-eggs', rating: 2 }],
      plan: ['grilled-cheese'],
      checks: ['butter', 'cheddar', 'sandwich-bread'],
    })
    await expect(page.getByText(/^Everything is in the cart\. Tap “Done shopping”/)).toBeVisible()
  })

  test('a recipe shopped for can go back on the list', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { plan: ['chopped-salad'], shopped: ['chopped-salad'] })
    await expect(page.getByRole('checkbox')).toHaveCount(0)
    await page.getByRole('button', { name: 'Put it back on the list' }).click()
    await expect(page.getByRole('checkbox', { name: /Lemon/ })).toBeVisible()
    await expect(page.getByText('Groceries bought')).toHaveCount(0)
    expect(kitchen.backend.table('plan_items')).toMatchObject([{ recipe_id: 'chopped-salad', shopped: false }])
  })

  test('a staple that ran out goes back on the list from This week', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { logs: [{ recipe: 'soft-scrambled-eggs', rating: 2 }], plan: ['grilled-cheese'], pantry: ['butter'] })
    await page.getByRole('button', { name: 'Put it on the list: salted butter' }).click()
    await expect(page.getByRole('checkbox', { name: /Salted butter/ })).toBeVisible()
    expect(kitchen.backend.table('pantry_items')).toEqual([])
  })

  test('a change that would lock a planned recipe says so', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/soft-scrambled-eggs', { logs: [{ recipe: 'soft-scrambled-eggs', rating: 2 }], plan: ['grilled-cheese'] })
    await page.getByRole('link', { name: /Change/ }).click()
    await expect(page.getByText(/Grilled cheese is on this week’s plan\./).first()).toBeVisible()
  })

  test('a planned recipe that is locked says which cooks open it', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { plan: ['grilled-cheese'] })
    await expect(page.locator('.plan-row').filter({ hasText: 'Grilled cheese' })).toContainText('Opens after you cook Soft scrambled eggs on toast')
  })

  test('planning ahead: a locked recipe goes on the plan once what opens it is planned', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/grilled-cheese', FRESH)
    // Locked, and nothing that opens it is planned: no way to plan it yet.
    await expect(page.getByRole('button', { name: 'Add to this week' })).toHaveCount(0)
    await page.goto('#/shop')
    await page.getByRole('button', { name: 'Add Soft scrambled eggs on toast to this week' }).click()
    // The eggs open it, so This week offers it now, saying what it waits for.
    const ahead = page.locator('.plan-row').filter({ hasText: 'Grilled cheese' })
    await expect(ahead).toContainText('Opens after you cook Soft scrambled eggs on toast')
    await page.getByRole('button', { name: 'Add Grilled cheese to this week' }).click()
    expect(kitchen.backend.table('plan_items').map((row) => row.recipe_id)).toEqual(['soft-scrambled-eggs', 'grilled-cheese'])
    // One list covers both: the bread and cheddar are on it.
    await expect(page.getByRole('checkbox', { name: /Sandwich bread/ })).toBeVisible()
    // Still locked: it cannot be cooked yet.
    await page.goto('#/cook/grilled-cheese/0')
    await expect(page.getByText(/Grilled cheese is locked/)).toBeVisible()
  })

  test('the pantry keeps a staple off the list until it is unticked', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { logs: [{ recipe: 'soft-scrambled-eggs', rating: 2 }], plan: ['grilled-cheese'], pantry: ['butter'] })
    await expect(page.getByRole('checkbox', { name: /Salted butter/ })).toHaveCount(0)
    await page.getByRole('link', { name: 'pantry' }).click()
    await expect(page.getByRole('checkbox', { name: /Salted butter/ })).toBeChecked()
    await page.getByRole('checkbox', { name: /Salted butter/ }).click()
    await expect(page.getByRole('checkbox', { name: /Salted butter/ })).not.toBeChecked()
    expect(kitchen.backend.table('pantry_items')).toEqual([])
    await page.goto('#/shop')
    await expect(page.getByRole('checkbox', { name: /Salted butter/ })).toBeVisible()
  })

  test('puts the kit the plan still needs on the list, checked off on the phone, and Done shopping puts it in the kit', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { plan: ['chopped-salad'], kit: ['chefs-knife', 'cutting-board', 'large-bowl'] })
    const kit = page.locator('.aisle').filter({ has: page.getByRole('heading', { name: 'Kit' }) })
    await expect(kit.locator('.row-title')).toHaveText(['Measuring spoons', 'Small bowls', 'Fork', 'Paper towels', 'Plastic wrap'])
    // With no signal: a kit check is on the phone, like a grocery check.
    kitchen.backend.loseSignal()
    const fork = kit.getByRole('checkbox', { name: /^Fork/ })
    await fork.click()
    await expect(fork).toBeChecked()
    await expect(fork).toBeFocused()
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(kitchen.backend.table('kit_items').map((row) => row.equipment_id)).not.toContain('fork')
    // Kept on the phone: still checked off after a reload (which needs signal to load the kitchen).
    kitchen.backend.restoreSignal()
    await page.reload()
    await expect(fork).toBeChecked()
    page.once('dialog', (dialog) => void dialog.accept())
    await page.getByRole('button', { name: 'Done shopping' }).click()
    await expect(page.locator('.shop-done')).toBeVisible()
    expect(kitchen.backend.table('kit_items').map((row) => row.equipment_id)).toContain('fork')
    await expect(kit.getByRole('checkbox', { name: /^Fork/ })).toHaveCount(0)
  })

  test('with nothing checked off in the kit, the list points to it instead of listing every tool', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { plan: ['chopped-salad'] })
    const kit = page.locator('.aisle').filter({ has: page.getByRole('heading', { name: 'Kit' }) })
    await expect(kit).toContainText('Check off your kit first, and this list will say which tools you still need.')
    await expect(kit.getByRole('checkbox')).toHaveCount(0)
  })

  test('with the groceries bought, the plan still says what kit it needs', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { plan: ['chopped-salad'], shopped: ['chopped-salad'], kit: ['chefs-knife', 'cutting-board', 'large-bowl'] })
    await expect(page.getByText('To cook these you also need: measuring spoons, small bowls, fork, paper towels, and plastic wrap.')).toBeVisible()
  })

  test('with no signal, checks still work, and a failed Done shopping keeps them', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { plan: ['chopped-salad'] })
    await expect(page.getByRole('checkbox', { name: /Lemon/ })).toBeVisible()
    // The store has no signal: every request fails from here (this route goes ahead of the fake's).
    const offline = (route: Route) => route.abort('internetdisconnected')
    await page.route('https://e2e.supabase.test/**', offline)
    // The groceries: a check of one is on the phone. (A kit line is a write to the kit, which needs signal.)
    const groceries = page.locator('.aisle').filter({ hasNot: page.getByRole('heading', { name: 'Kit' }) })
    for (const box of await groceries.getByRole('checkbox').all()) await box.click()
    await expect(groceries.getByRole('checkbox', { checked: false })).toHaveCount(0)
    await page.getByRole('button', { name: 'Done shopping' }).click()
    await expect(page.getByRole('alert')).toHaveText(
      'Could not finish shopping: No connection. Check your signal and try again. Your checks are kept on this phone.',
    )
    expect(await phoneChecks(page)).toEqual(SALAD.toSorted())
    // Signal again: the same tap finishes it.
    await page.unroute('https://e2e.supabase.test/**', offline)
    await page.getByRole('button', { name: 'Done shopping' }).click()
    await expect(page.locator('.shop-done')).toBeVisible()
    expect(kitchen.backend.table('plan_items')).toMatchObject([{ recipe_id: 'chopped-salad', shopped: true }])
  })

  test('shares what is still to buy as text', async ({ page, kitchen }) => {
    // The share sheet is the phone's; here it records what it was handed.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', {
        value: (data: ShareData) => {
          sessionStorage.setItem('shared', JSON.stringify(data))
          return Promise.resolve()
        },
      })
    })
    await kitchen.open('#/shop', { plan: ['grilled-cheese'], checks: ['sandwich-bread'] })
    await page.getByRole('button', { name: 'Share the list' }).click()
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('shared'))).not.toBeNull()
    const shared = JSON.parse((await page.evaluate(() => sessionStorage.getItem('shared'))) ?? '{}') as ShareData
    expect(shared.title).toBe('Grocery list')
    expect(shared.text).toContain('Grocery list for Grilled cheese\n\nDairy and eggs\n- ')
    // Already in the cart, so not on the shared list.
    expect(shared.text).not.toContain('bread')
  })

  test('closing the share sheet is not an error', async ({ page, kitchen }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', {
        value: () => Promise.reject(new DOMException('Share canceled', 'AbortError')),
      })
    })
    await kitchen.open('#/shop', { plan: ['grilled-cheese'] })
    await page.getByRole('button', { name: 'Share the list' }).click()
    await expect(page.getByRole('button', { name: 'Share the list' })).toBeEnabled()
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('a price must be a price', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { plan: ['chopped-salad'] })
    await page.getByRole('button', { name: 'Correct the price of Lemon' }).click()
    await page.getByLabel(/Lemon/).fill('a lot')
    await page.getByRole('button', { name: 'Save price' }).click()
    await expect(page.getByRole('alert')).toHaveText('Enter the price you paid, like 3.49.')
    expect(kitchen.backend.table('price_overrides')).toEqual([])
  })

  test('cancelling Done shopping keeps the plan and the checks', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { plan: ['chopped-salad'], checks: ['lemon'] })
    page.once('dialog', (dialog) => void dialog.dismiss())
    await page.getByRole('button', { name: 'Done shopping' }).click()
    await expect(page.getByRole('link', { name: 'Chopped salad with lemon vinaigrette' })).toBeVisible()
    // Since 00006 the plan keeps its row either way: what Done shopping would change is "shopped".
    expect(kitchen.backend.table('plan_items')).toMatchObject([{ recipe_id: 'chopped-salad', shopped: false }])
    expect(await phoneChecks(page)).toEqual(['lemon'])
  })

  test('a corrected price changes what the recipe page says you keep', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/chopped-salad', { prices: { feta: 900 } })
    // Feta at $9.00 for a 4 oz tub instead of $3.49. The salad uses the whole tub, so cooking two
    // servings costs $5.51 more, and you keep $11.25 instead of $16.76.
    await expect(page.locator('.tab-kept mark')).toHaveText('$11.25')
  })

  test('a corrected price that makes ordering the cheaper one says so plainly, not as money kept', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/chopped-salad', { orders: { 'chopped-salad': 100 } })
    await expect(page.locator('.tab-over')).toHaveText('Cooking costsFor 2 servings$5.85 more each time')
    // Yolk means earned: no marker here.
    await expect(page.locator('.tab mark')).toHaveCount(0)
  })

  test('the ordering price is corrected on the recipe page, and can go back to the estimate', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/chopped-salad')
    const kept = page.locator('.tab-kept mark')
    await expect(kept).toHaveText('$16.76')
    // $9.50 on the menu is $12.64 with fees and tip. The form asks for the menu price.
    await page.getByRole('button', { name: '$12.64: correct the menu price' }).click()
    const field = page.getByLabel(/Side Greek salad/)
    await expect(field).toBeFocused()
    await expect(field).toHaveValue('9.50')
    await field.fill('a lot')
    await page.getByRole('button', { name: 'Save price' }).click()
    await expect(page.getByRole('alert')).toHaveText('Enter the menu price of one serving, like 12.50.')
    expect(kitchen.backend.table('order_prices')).toEqual([])

    await field.fill('12')
    // The sum the cook was looking at, worked out as it is typed.
    await expect(page.locator('.price-sum')).toHaveText('$12.00 on the menu comes to $15.96 a serving with fees and tip.')
    // A slip of the decimal point is asked about, and "No" saves nothing.
    await field.fill('950')
    const asked: string[] = []
    page.once('dialog', (dialog) => {
      asked.push(dialog.message())
      void dialog.dismiss()
    })
    await page.getByRole('button', { name: 'Save price' }).click()
    expect(asked).toEqual(['That is $950.00. The estimate is $9.50. Save $950.00?'])
    expect(kitchen.backend.table('order_prices')).toEqual([])
    // Saved as it stood, it is no correction: nothing is stored to pin today's estimate.
    await field.fill('9.50')
    await page.getByRole('button', { name: 'Save price' }).click()
    await expect(page.getByRole('button', { name: '$12.64: correct the menu price' })).toBeFocused()
    expect(kitchen.backend.table('order_prices')).toEqual([])
    await page.getByRole('button', { name: '$12.64: correct the menu price' }).click()
    await field.fill('12')
    await page.getByRole('button', { name: 'Save price' }).click()
    // $12.00 on the menu: two servings cost $6.65 more to order, so you keep that much more.
    const price = page.getByRole('button', { name: '$15.96: correct the menu price' })
    await expect(price).toBeFocused()
    await expect(page.locator('.tab-order')).toContainText('your price')
    await expect(kept).toHaveText('$23.41')
    expect(kitchen.backend.table('order_prices')).toMatchObject([{ recipe_id: 'chopped-salad', menu_price_cents: 1200 }])

    await price.click()
    await page.getByRole('button', { name: 'Go back to the estimate, $9.50' }).click()
    await expect(page.getByRole('button', { name: '$12.64: correct the menu price' })).toBeFocused()
    await expect(kept).toHaveText('$16.76')
    expect(kitchen.backend.table('order_prices')).toEqual([])
  })

  test('a corrected ordering price re-scores the cooks already logged', async ({ page, kitchen }) => {
    await kitchen.open('#/', { ...SALAD_DONE, orders: { 'chopped-salad': 1200 } })
    await expect(page.getByText('$23.41')).toBeVisible()
  })

  test('an ordering price that does not save says so and keeps the form', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/chopped-salad')
    await page.getByRole('button', { name: /correct the menu price/ }).click()
    kitchen.backend.failNext('order_prices', 'POST', 'the server said no')
    await page.getByLabel(/Side Greek salad/).fill('12')
    await page.getByRole('button', { name: 'Save price' }).click()
    await expect(page.getByRole('alert')).toContainText('Could not save the price')
    await expect(page.locator('.tab-kept mark')).toHaveText('$16.76')
  })

  test('a staple already at home goes to the pantry from the list', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { ...SALAD_DONE, plan: ['sheet-pan-sausage'] })
    // The line after it in the list, by the order the list shows, once the list is on screen.
    await expect(page.getByRole('checkbox', { name: /Kosher salt/ })).toBeVisible()
    const groceries = page.locator('.aisle').filter({ hasNot: page.getByRole('heading', { name: 'Kit' }) })
    const boxes = groceries.locator('.checks-cart input[type=checkbox]')
    const names = await groceries.locator('.checks-cart .check-label .row-title').allTextContents()
    const after = names[names.indexOf('Kosher salt') + 1] ?? names[names.indexOf('Kosher salt') - 1]
    expect(await boxes.count()).toBe(names.length)
    await page.getByRole('button', { name: 'Have it: kosher salt' }).click()
    await expect(page.getByRole('checkbox', { name: /Kosher salt/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Put it on the list: kosher salt' })).toBeVisible()
    expect(kitchen.backend.table('pantry_items')).toMatchObject([{ ingredient_id: 'kosher-salt' }])
    // Focus moves to the neighbouring line, not the top of a long list.
    await expect(page.getByRole('checkbox', { name: new RegExp(`^${after}`) })).toBeFocused()
    // And back on the list, the salt's own box takes it.
    await page.getByRole('button', { name: 'Put it on the list: kosher salt' }).click()
    await expect(page.getByRole('checkbox', { name: /^Kosher salt/ })).toBeFocused()
  })

  test('in the store the list comes first, and This week offers recipes to add', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { plan: ['chopped-salad'] })
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Grocery list', 'The plan', 'More for this week'])
    await page.getByRole('button', { name: 'Add Soft scrambled eggs on toast to this week' }).click()
    await expect(page.getByRole('link', { name: 'Soft scrambled eggs on toast' }).first()).toBeVisible()
    expect(kitchen.backend.table('plan_items').map((row) => row.recipe_id)).toEqual(['chopped-salad', 'soft-scrambled-eggs'])
  })

  test('the menu puts its suggestion on this week in one tap', async ({ page, kitchen }) => {
    await kitchen.open('./', FRESH)
    const tray = page.locator('.tray')
    await tray.getByRole('button', { name: 'Add to this week' }).click()
    await expect(tray.getByText('On this week’s plan')).toBeVisible()
    await expect(tray.getByRole('button', { name: 'Add to this week' })).toHaveCount(0)
    expect(kitchen.backend.table('plan_items')).toMatchObject([{ recipe_id: 'soft-scrambled-eggs' }])
  })

  test('Done shopping leaves alone what another device added meanwhile', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { plan: ['chopped-salad'], checks: SALAD })
    await expect(page.getByRole('checkbox', { name: /Lemon/ })).toBeChecked()
    // The laptop plans the eggs after the phone loaded its list.
    kitchen.backend.writeElsewhere('plan_items', { recipe_id: 'soft-scrambled-eggs', shopped: false })
    await page.getByRole('button', { name: 'Done shopping' }).click()
    await expect(page.locator('.shop-done')).toBeVisible()
    const plan = Object.fromEntries(kitchen.backend.table('plan_items').map((row) => [row.recipe_id, row.shopped]))
    expect(plan).toEqual({ 'chopped-salad': true, 'soft-scrambled-eggs': false })
  })
})

test.describe('the cart, round 9', () => {
  const everything = (id: string) => recipeById(id).content.ingredients.map((line) => line.ingredientId)

  test('Done shopping says groceries left keep their recipe on the list, and kit left only itself', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', {
      plan: ['chopped-salad'],
      kit: ['chefs-knife', 'cutting-board', 'large-bowl'],
      checks: everything('chopped-salad').filter((id) => id !== 'tomato'),
    })
    const asked: string[] = []
    page.once('dialog', (dialog) => {
      asked.push(dialog.message())
      void dialog.dismiss()
    })
    await page.getByRole('button', { name: 'Done shopping' }).click()
    expect(asked[0]).toMatch(
      /^Not checked off: tomato\. Chopped salad with lemon vinaigrette stays on the list for it\. The kit not checked off stays on This week too: .+\. Finish shopping\?$/,
    )
  })

  test('staples checked off for a recipe cooked before Done shopping still go into the pantry', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/chopped-salad/log', { plan: ['chopped-salad'], checks: ['kosher-salt', 'olive-oil', 'tomato'] })
    await rateAndSave(page, 'Decent')
    // The save lands, and takes the page to the menu, before the test goes on to This week.
    await expect(page.getByRole('region', { name: 'This cook' })).toBeVisible()
    await page.goto('#/shop')
    await expect(page.getByRole('heading', { name: 'Also in the cart' })).toBeVisible()
    await expect(page.getByText('Checked off for a recipe no longer on the list. Done shopping puts them in your pantry.')).toBeVisible()
    await expect(page.getByRole('checkbox', { name: 'Kosher salt' })).toBeChecked()
    await page.getByRole('button', { name: 'Done shopping' }).click()
    await expect(page.locator('.shop-done')).toBeFocused()
    expect(kitchen.backend.table('pantry_items').map((row) => row.ingredient_id).toSorted()).toEqual(['kosher-salt', 'olive-oil'])
  })
})

test.describe('the cart, round 10', () => {
  const everything = (id: string) => recipeById(id).content.ingredients.map((line) => line.ingredientId)
  const thighs = recipeById('seared-chicken-thighs')
  const OPEN = { logs: pathTo(thighs, []).map((recipe) => ({ recipe: recipe.id, rating: 2 as const })) }

  test('a late Done shopping dates the groceries by the day they were checked off', async ({ page, kitchen }) => {
    // Everything checked off in the store on Saturday; Done shopping tapped on Monday.
    await page.clock.install({ time: new Date('2026-10-12T17:00:00-05:00') })
    await kitchen.open('#/shop', {
      ...OPEN,
      plan: [thighs.id],
      kit: thighs.content.equipment,
      checks: everything(thighs.id),
      checkedSince: '2026-10-10T18:00:00-05:00',
    })
    await expect(page.getByText(/in the cart\. The first was checked off Saturday\.$/)).toBeVisible()
    await page.getByRole('button', { name: 'Done shopping' }).click()
    // Chicken keeps two days from Saturday: today is its last.
    await expect(page.locator('.shop-done')).toContainText(`${thighs.title}: cook it by today`)
    expect(kitchen.backend.table('plan_items')).toMatchObject([{ recipe_id: thighs.id, shopped: true, shopped_on: '2026-10-10' }])
  })

  test('a long run of kit put away is a count, under the day the meat is due', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-11T17:00:00-05:00') })
    await kitchen.open('#/shop', { ...OPEN, plan: [thighs.id], checks: everything(thighs.id), kitChecks: thighs.content.equipment })
    await page.getByRole('button', { name: 'Done shopping' }).click()
    const done = page.locator('.shop-done')
    await expect(done.locator('p').first()).toContainText(`${thighs.title}: cook it by Tuesday`)
    await expect(done.locator('p').nth(1)).toContainText(`Into your kit: ${thighs.content.equipment.length} things.`)
  })

  test('meat checked off for a recipe that stays on the list still gets its day', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-11T17:00:00-05:00') })
    // The store was out of broccoli.
    await kitchen.open('#/shop', {
      ...OPEN,
      plan: [thighs.id],
      kit: thighs.content.equipment,
      checks: everything(thighs.id).filter((id) => id !== 'broccoli'),
    })
    page.once('dialog', (dialog) => void dialog.accept())
    await page.getByRole('button', { name: 'Done shopping' }).click()
    await expect(page.locator('.shop-done')).toContainText(
      'The boneless skinless chicken thighs you checked off: cook it by Tuesday, or freeze it tonight.',
    )
  })

  test('what is in the cart for a recipe cooked since shows while shopping, and can come out', async ({ page, kitchen }) => {
    const aglio = everything('aglio-e-olio')
    const only = everything('chopped-salad').find((id) => INGREDIENTS[id].staple && !aglio.includes(id))
    if (only === undefined) throw new Error('The salad has no staple of its own')
    await kitchen.open('#/cook/chopped-salad/log', { plan: ['chopped-salad', 'aglio-e-olio'], checks: [only] })
    await rateAndSave(page, 'Decent')
    // The save lands, and takes the page to the menu, before the test goes on to This week.
    await expect(page.getByRole('region', { name: 'This cook' })).toBeVisible()
    await page.goto('#/shop')
    // The aglio's list is on screen, and the salad's staple is still in the cart.
    await expect(page.getByRole('heading', { name: 'Grocery list' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Also in the cart' })).toBeVisible()
    const box = page.getByRole('checkbox', { name: INGREDIENTS[only].name })
    await expect(box).toBeChecked()
    // Unchecked, it leaves the cart and the aisle with it: a click, since there is no box left to see unchecked.
    await box.click()
    await expect(page.getByRole('heading', { name: 'Also in the cart' })).toHaveCount(0)
    expect(await phoneChecks(page)).toEqual([])
  })

  test('“Clear the cart” unchecks everything, once asked', async ({ page, kitchen }) => {
    await kitchen.open('#/shop', { plan: ['chopped-salad'], checks: ['lemon', 'tomato'] })
    await expect(page.getByText(/^2 of \d+ things in the cart\./)).toBeVisible()
    page.once('dialog', (dialog) => void dialog.accept())
    await page.getByRole('button', { name: 'Clear the cart' }).click()
    await expect(page.getByText(/^0 of \d+ things in the cart\./)).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Grocery list' })).toBeFocused()
    expect(await phoneChecks(page)).toEqual([])
  })

  test('the plan row says when meat is frozen, and when it has gone in the fridge', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-04T17:00:00-05:00') })
    await kitchen.open('#/shop', { ...OPEN, plan: [thighs.id], shopped: [thighs.id], shoppedOn: { [thighs.id]: '2026-10-04' } })
    await page.getByRole('button', { name: `I froze it: ${thighs.title}` }).click()
    await expect(page.getByText('Groceries bought, the meat in the freezer')).toBeVisible()
    await page.getByRole('button', { name: `Moved it to the fridge: ${thighs.title}` }).click()
    await expect(page.getByText('Thawing in the fridge, to cook from tomorrow')).toBeVisible()
    await expect(page.getByRole('link', { name: thighs.title })).toBeFocused()
  })
})
