import { recipeById } from '../src/curriculum/recipes'
import { pathTo } from '../src/lib/progress'
import { expect, FRESH, test } from './kitchen'

// The first night: one dish, and only what it needs (Get ready), and the
// stove drill that needs no food.

const eggs = recipeById('soft-scrambled-eggs')
const everything = (id: string) => recipeById(id).content.ingredients.map((line) => line.ingredientId)

test.describe('get ready', () => {
  test('lists only what the dish uses, and a check goes into the kit and the pantry', async ({ page, kitchen }) => {
    await kitchen.open('./', FRESH)
    await page.getByRole('link', { name: /^See what soft scrambled eggs on toast needs/ }).click()
    await expect(page.getByRole('heading', { name: 'Get ready: Soft scrambled eggs on toast', level: 1 })).toBeFocused()
    const tools = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Tools' }) })
    // The eggs' eight tools, not the kit's whole catalogue.
    await expect(tools.getByRole('checkbox')).toHaveCount(eggs.content.equipment.length)
    await expect(tools).toContainText(`0 of ${eggs.content.equipment.length} in your kit`)
    // A kit check lands once Supabase has it.
    await tools.getByRole('checkbox', { name: /^Toaster/ }).click()
    await expect(tools.getByRole('checkbox', { name: /^Toaster/ })).toBeChecked()
    await expect(tools).toContainText(`1 of ${eggs.content.equipment.length} in your kit`)
    expect(kitchen.backend.table('kit_items').map((row) => row.equipment_id)).toEqual(['toaster'])

    const staples = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Staples' }) })
    await staples.getByRole('checkbox', { name: /^Large eggs/ }).click()
    await expect(staples.getByRole('checkbox', { name: /^Large eggs/ })).toBeChecked()
    expect(kitchen.backend.table('pantry_items').map((row) => row.ingredient_id)).toEqual(['eggs'])

    // What is left is named, and goes on a list with the dish.
    const left = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Still to get' }) })
    await expect(left.getByRole('listitem').filter({ hasText: 'Toaster' })).toHaveCount(0)
    await expect(left.getByRole('listitem').filter({ hasText: 'Oven mitts' })).toHaveCount(1)
    await expect(left.getByRole('listitem').filter({ hasText: 'Large eggs' })).toHaveCount(0)
    await left.getByRole('button', { name: 'Add to this week' }).click()
    await expect(left.getByRole('status')).toHaveText('Added to this week.')
    expect(kitchen.backend.table('plan_items').map((row) => row.recipe_id)).toEqual([eggs.id])
    await left.getByRole('link', { name: 'Open the grocery list' }).click()
    // The list has the tools too, as its last aisle.
    await expect(page.getByRole('heading', { name: 'This week', level: 1 })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: /^Oven mitts/ })).toBeVisible()
  })

  test('with everything in, it goes straight to cooking', async ({ page, kitchen }) => {
    await kitchen.open(`#/ready/${eggs.id}`, { ...FRESH, kit: eggs.content.equipment, pantry: everything(eggs.id) })
    const ready = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Ready', exact: true }) })
    await expect(ready).toContainText('You have everything it needs.')
    await ready.getByRole('link', { name: 'Start cooking' }).click()
    await expect(page.getByRole('heading', { name: /Get everything out/ })).toBeVisible()
  })

  test('a tool that something else in the kit covers counts as there', async ({ page, kitchen }) => {
    // The aglio's 12-inch skillet: a cast-iron one does its job.
    const aglio = recipeById('aglio-e-olio')
    const logs = pathTo(aglio, []).map((recipe) => ({ recipe: recipe.id, rating: 2 as const }))
    await kitchen.open('#/ready/aglio-e-olio', { logs, kit: ['cast-iron-skillet'] })
    await expect(page.getByText('Something else in your kit does this job.')).toBeVisible()
    const tools = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Tools' }) })
    await expect(tools).toContainText(`1 of ${aglio.content.equipment.length} in your kit`)
    const left = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Still to get' }) })
    await expect(left.getByRole('listitem').filter({ hasText: '12-inch skillet' })).toHaveCount(0)
    await expect(left.getByRole('listitem').filter({ hasText: 'Tongs' })).toHaveCount(1)
  })

  test('a fresh thing is bought for the dish, never checked off as a staple', async ({ page, kitchen }) => {
    await kitchen.open('#/ready/chopped-salad', FRESH)
    const bought = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Bought for this dish' }) })
    await expect(bought).toContainText('Cucumber')
    await expect(bought.getByRole('checkbox')).toHaveCount(0)
    await expect(page.getByRole('checkbox', { name: /^Cucumber/ })).toHaveCount(0)
  })

  test('a locked dish has nothing to get ready', async ({ page, kitchen }) => {
    await kitchen.open('#/ready/carbonara', FRESH)
    await expect(page.getByRole('heading', { name: 'Spaghetti carbonara is locked', level: 1 })).toBeVisible()
  })
})

test.describe('know your stove', () => {
  test('is a drill with water and no food, one tap from the menu, and stores nothing', async ({ page, kitchen }) => {
    await kitchen.open('./', FRESH)
    await page.getByRole('navigation', { name: 'Shopping, kit, spices, and the stove' }).getByRole('link', { name: 'Stove' }).click()
    await expect(page.getByRole('heading', { name: 'Know your stove', level: 1 })).toBeFocused()
    await expect(page.locator('.method > li')).toHaveCount(7)
    await expect(page.locator('.method')).toContainText('A pan with a nonstick coating is never heated empty')
    await expect(page.locator('.settings dt')).toHaveText(['Low', 'Medium-low', 'Medium', 'Medium-high', 'High'])
    // Nothing is logged, learned or kept: it is not a recipe.
    expect(kitchen.backend.table('cook_logs')).toEqual([])
    await page.getByRole('link', { name: 'Menu' }).click()
    await expect(page.getByRole('link', { name: /Remy/ })).toContainText('Level 1 dishwasher')
  })
})

test.describe('which version this is', () => {
  test('the menu’s foot says when this deploy was made', async ({ page, kitchen }) => {
    await kitchen.open('./', FRESH)
    await expect(page.locator('.footer')).toContainText(/Version of [A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2} [AP]M/)
  })
})
