import { expect, FRESH, test } from './kitchen'

// Everything the First course uses.
const FIRST_COURSE_KIT = [
  'chefs-knife',
  'cutting-board',
  'butter-knife',
  'grater',
  'small-nonstick-skillet',
  'large-skillet',
  'skillet-lid',
  'small-saucepan',
  'large-pot',
  'sheet-pan',
  'tongs',
  'spatula',
  'silicone-spatula',
  'colander',
  'strainer',
  'measuring-spoons',
  'measuring-cups',
  'oven-mitts',
  'toaster',
  'large-bowl',
  'small-bowl',
  'mug',
  'fork',
  'paper-towels',
  'plastic-wrap',
]

test.describe('the kit', () => {
  test('ticking what you own saves it and clears it from the recipes', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/chopped-salad', FRESH)
    const equipment = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Equipment' }) })
    // With nothing ticked yet, one pointer to the kit instead of a marker on every tool.
    await expect(equipment.getByText('Not in your kit yet')).toHaveCount(0)
    await expect(equipment.getByText(/^Check off what you own in your kit/)).toBeVisible()

    await equipment.getByRole('link', { name: 'your kit' }).click()
    await expect(page.getByRole('heading', { name: 'Your kit' })).toBeVisible()
    // The Fourth course adds no new kit.
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'To start',
      'New for the second course',
      'New for the third course',
    ])
    await page.getByRole('checkbox', { name: /Chef’s knife/ }).click()
    await expect(page.getByRole('checkbox', { name: /Chef’s knife/ })).toBeChecked()
    expect(kitchen.backend.table('kit_items')).toMatchObject([{ equipment_id: 'chefs-knife' }])

    await page.goBack()
    await expect(equipment.getByText('Not in your kit yet')).toHaveCount(7)
  })

  test('the menu says how much kit each course still needs', async ({ page, kitchen }) => {
    await kitchen.open('./', { kit: FIRST_COURSE_KIT })
    const course = (name: string) => page.locator('section').filter({ has: page.getByRole('heading', { name }) })
    await expect(course('First course').getByRole('link', { name: /Kit:/ })).toHaveCount(0)
    await expect(course('Second course').getByRole('link', { name: /Kit:/ })).toHaveText('Kit: 13 new things to get')
    // The same count the kit screen gives under “New for the third course”.
    await expect(course('Third course').getByRole('link', { name: /Kit:/ })).toHaveText('Kit: 6 new things to get')
    await expect(course('Fourth course').getByRole('link', { name: /Kit:/ })).toHaveCount(0)
  })

  test('one tap ticks everything a course adds', async ({ page, kitchen }) => {
    await kitchen.open('#/kit', { kit: ['chefs-knife'] })
    const start = page.locator('section').filter({ has: page.getByRole('heading', { name: 'To start' }) })
    // It asks first: a stray tap would take a course of tools off every list. "No" checks nothing off.
    const asked: string[] = []
    page.once('dialog', (dialog) => {
      asked.push(dialog.message())
      void dialog.dismiss()
    })
    await start.getByRole('button', { name: 'I have all of these' }).click()
    expect(asked).toEqual([`Check off all ${FIRST_COURSE_KIT.length - 1} as things you own?`])
    expect(kitchen.backend.table('kit_items')).toHaveLength(1)
    page.once('dialog', (dialog) => void dialog.accept())
    await start.getByRole('button', { name: 'I have all of these' }).click()
    await expect(start.getByText('You have all of it.')).toBeVisible()
    await expect(start.getByRole('button', { name: 'I have all of these' })).toHaveCount(0)
    const owned = kitchen.backend.table('kit_items').map((row) => row.equipment_id)
    expect([...owned].sort()).toEqual([...FIRST_COURSE_KIT].sort())
    // The other courses are untouched.
    const second = page.locator('section').filter({ has: page.getByRole('heading', { name: 'New for the second course' }) })
    await expect(second.getByRole('button', { name: 'I have all of these' })).toBeVisible()
  })

  test('a stainless or cast-iron skillet counts as a 12-inch skillet', async ({ page, kitchen }) => {
    await kitchen.open('#/kit', { kit: ['steel-skillet'] })
    const large = page.getByRole('listitem').filter({ hasText: /^12-inch skillet/ })
    await expect(large).toContainText('Something else in your kit does this job.')
    await expect(large.getByRole('checkbox')).not.toBeChecked()
  })

  test('cook mode lists the equipment and marks what is missing', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/chopped-salad/0', { kit: ['chefs-knife', 'cutting-board', 'large-bowl', 'fork'] })
    await expect(page.getByText('Measuring spoons')).toBeVisible()
    await expect(page.getByText('Not in your kit yet')).toHaveCount(4)
  })
})
