// What a cook learns from the last one: what Nailed it looks like, what went
// wrong, the fix on its step next time, and a way back in after weeks away.

import { recipeById } from '../src/curriculum/recipes'
import { pathTo } from '../src/lib/progress'
import { expect, FRESH, rateAndSave, test } from './kitchen'

const salad = recipeById('chopped-salad')
const trouble = (id: string) => {
  const found = salad.content.troubles.find((candidate) => candidate.id === id)
  if (found === undefined) throw new Error(`The salad has no trouble ${id}`)
  return found
}

test.describe('what went wrong', () => {
  test('the log form shows what Nailed it looks like, and asks what went wrong once the rating says something did', async ({
    page,
    kitchen,
  }) => {
    await kitchen.open('#/cook/chopped-salad/log', FRESH)
    const cues = page.locator('.cues')
    await expect(cues).toContainText('What Nailed it looks like')
    await expect(cues.locator('li')).toHaveCount(salad.content.nailedIt.length)
    // Read with the ratings, so a screen reader hears the cues before choosing.
    await expect(page.locator('fieldset.ratings')).toHaveAttribute('aria-describedby', /nailed-it/)
    await expect(page.getByRole('group', { name: 'What went wrong?' })).toHaveCount(0)
    await page.getByRole('radio', { name: /^Rough/ }).check()
    const wrong = page.getByRole('group', { name: 'What went wrong?' })
    await expect(wrong.getByRole('checkbox')).toHaveCount(salad.content.troubles.length)
    await wrong.getByRole('checkbox', { name: trouble('tasted-flat').sign }).check()
    // Nailed it has nothing to fix: the question goes, and nothing is kept.
    await page.getByRole('radio', { name: /^Nailed it/ }).check()
    await expect(page.getByRole('group', { name: 'What went wrong?' })).toHaveCount(0)
    await page.getByRole('radio', { name: /^Rough/ }).check()
    await rateAndSave(page, 'Rough')
    await expect(page.getByRole('region', { name: 'This cook' })).toBeVisible()
    expect(kitchen.backend.table('cook_logs')).toMatchObject([{ recipe_id: salad.id, rating: 1, troubles: ['tasted-flat'] }])
  })

  test('a Nailed it cook keeps no troubles, even ones checked before the rating changed', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/chopped-salad/log', FRESH)
    await page.getByRole('radio', { name: /^Decent/ }).check()
    await page.getByRole('group', { name: 'What went wrong?' }).getByRole('checkbox', { name: trouble('too-sour').sign }).check()
    await rateAndSave(page, 'Nailed it')
    await expect(page.getByRole('region', { name: 'This cook' })).toBeVisible()
    expect(kitchen.backend.table('cook_logs')).toMatchObject([{ rating: 3, troubles: [] }])
  })

  test('the next cook shows each fix on its step, and all of them before it starts', async ({ page, kitchen }) => {
    const flat = trouble('tasted-flat')
    await kitchen.open('#/cook/chopped-salad/0', { logs: [{ recipe: salad.id, rating: 1, troubles: ['tasted-flat', 'board-slid'] }] })
    const before = page.locator('.last-time')
    await expect(before).toContainText('Last time:')
    await expect(before).toContainText(`${flat.sign}. ${flat.fix} (step ${flat.step})`)
    await page.goto(`#/cook/chopped-salad/${flat.step}`)
    await expect(page.locator('.last-time')).toContainText(flat.fix)
    // Heard as well as seen: the step's live region says it after the step.
    await expect(page.locator('.cook-count')).toContainText(`Last time: ${flat.sign.charAt(0).toLowerCase()}${flat.sign.slice(1)}. ${flat.fix}`)
    // A step with nothing to fix says nothing about last time.
    const clean = salad.content.steps.findIndex((_, index) => !salad.content.troubles.some((t) => t.step === index + 1)) + 1
    await page.goto(`#/cook/chopped-salad/${clean}`)
    await expect(page.locator('.last-time')).toHaveCount(0)
  })

  test('changing a cook can change what went wrong', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/chopped-salad', { logs: [{ recipe: salad.id, rating: 2, troubles: ['too-sour'] }] })
    await page.getByRole('link', { name: /Oct 1, 2026/ }).first().click()
    const wrong = page.getByRole('group', { name: 'What went wrong?' })
    await expect(wrong.getByRole('checkbox', { name: trouble('too-sour').sign })).toBeChecked()
    await wrong.getByRole('checkbox', { name: trouble('too-sour').sign }).uncheck()
    await wrong.getByRole('checkbox', { name: trouble('board-slid').sign }).check()
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByRole('heading', { name: salad.title, level: 1 })).toBeVisible()
    expect(kitchen.backend.table('cook_logs')).toMatchObject([{ troubles: ['board-slid'] }])
  })
})

test.describe('back after weeks away', () => {
  test('the menu says welcome back, what is still the cook’s, and one easy way back in', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-11-10T18:00:00-06:00') })
    await kitchen.open('./', { logs: [{ recipe: salad.id, rating: 2, cookedOn: '2026-10-01' }] })
    const welcome = page.getByRole('region', { name: 'Welcome back' })
    await expect(welcome).toContainText('It has been 5 weeks since your last cook.')
    await expect(welcome).toContainText('Your 2 skills are still yours.')
    // The card under it is the way back in, and the only dish the menu names.
    await expect(welcome.getByRole('link')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: `An easy one to start again: ${salad.title}` })).toBeVisible()
  })

  test('a week already planned keeps its place on the card', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-11-10T18:00:00-06:00') })
    await kitchen.open('./', { logs: [{ recipe: salad.id, rating: 2, cookedOn: '2026-10-01' }], plan: ['sheet-pan-sausage'] })
    await expect(page.getByRole('region', { name: 'Welcome back' })).toBeVisible()
    await expect(page.getByRole('heading', { name: /^On this week’s plan: Sheet-pan/ })).toBeVisible()
  })

  test('says nothing after three weeks less a day', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-21T18:00:00-05:00') })
    await kitchen.open('./', { logs: [{ recipe: salad.id, rating: 2, cookedOn: '2026-10-01' }] })
    await expect(page.getByText('Cook this again').or(page.getByText('Cook this next'))).toBeVisible()
    await expect(page.getByRole('region', { name: 'Welcome back' })).toHaveCount(0)
  })
})

test.describe('make it yours', () => {
  const cooks = (ratings: readonly (1 | 2 | 3)[]) => ratings.map((rating) => ({ recipe: 'chopped-salad', rating }))

  test('a mastered recipe says how to cook it without the recipe, and one short of it does not', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/chopped-salad', { logs: cooks([2, 2, 3]) })
    const yours = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Make it yours' }) })
    await expect(yours).toContainText('add salt and acid until it tastes bright')
    await expect(yours.getByRole('listitem')).toHaveCount(3)
    await expect(yours).toContainText('What never changes.')
  })

  test('before mastery the page gives the idea and what never changes, and keeps the swaps back', async ({ page, kitchen }) => {
    // From the first look, before any cook: the one thing to hold on to while following the method as written.
    await kitchen.open('#/recipe/chopped-salad', FRESH)
    const idea = page.locator('section').filter({ has: page.getByRole('heading', { name: 'The idea' }) })
    await expect(idea).toContainText('Cut everything to one bite, then add salt and acid until it tastes bright.')
    await expect(idea).toContainText('What never changes. Rinse the vegetables under cold running water')
    await expect(idea).toContainText('Master it, and this page adds ways to make it yours.')
    await expect(idea.getByRole('listitem')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Make it yours' })).toHaveCount(0)
  })

  test('two good cooks are not enough for the swaps', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/chopped-salad', { logs: cooks([2, 3]) })
    await expect(page.getByRole('heading', { name: 'The idea' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Make it yours' })).toHaveCount(0)
  })

  test('a locked recipe and one past the First course say nothing of it yet', async ({ page, kitchen }) => {
    await kitchen.open('#/recipe/carbonara', FRESH)
    await expect(page.getByRole('heading', { name: 'Spaghetti carbonara' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'The idea' })).toHaveCount(0)
  })
  test('the cook that masters it says where to look', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/chopped-salad/log', { logs: cooks([2, 2]) })
    await rateAndSave(page, 'Nailed it')
    // A link, not a sentence: the dish's page is two screens down the menu.
    const link = page.getByRole('region', { name: 'This cook' }).getByRole('link', { name: 'Its page now says how to make it yours', includeHidden: true })
    await expect(link).toHaveAttribute('href', '#/recipe/chopped-salad')
  })
})

test.describe('something wrong, at the stove', () => {
  test('cook mode says what to do about it now, for whatever could have gone wrong by this step', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/soft-scrambled-eggs/4', FRESH)
    const wrong = page.locator('details').filter({ has: page.getByText('Something wrong?') })
    // Shut until asked: the step is what the screen is for.
    await expect(wrong).not.toHaveAttribute('open', '')
    await wrong.getByText('Something wrong?').click()
    // This step's first, then the ones before it; the eggs going rubbery is decided on the next step.
    await expect(wrong.locator('dt')).toHaveText([
      'The eggs were runny',
      'The eggs browned on the bottom',
      'The butter browned before the eggs',
      'There were streaks of white',
    ])
    await expect(wrong.locator('dd').first()).toHaveText(/^Keep stirring over medium-low until no liquid egg runs/)
    // On the next step it is shut again, and has that step's trouble first.
    await page.getByRole('link', { name: 'Next step' }).click()
    await expect(page.getByText('Step 5 of 6')).toBeVisible()
    await expect(wrong).not.toHaveAttribute('open', '')
    await wrong.getByText('Something wrong?').click()
    await expect(wrong.locator('dt').first()).toHaveText('The eggs went rubbery and dry')
    await expect(wrong.locator('dd').first()).toContainText('Turn off the burner and, with the oven mitt, take the pan off it now')
  })

  test('a trouble is offered from the step where it can be seen, not the one that decided it', async ({ page, kitchen }) => {
    // Unrinsed rice is gummy only once the lid comes off: "fluff it" under "Do not lift the lid" would lift it.
    const bowl = recipeById('fried-egg-rice-bowl')
    const logs = pathTo(bowl, []).map((recipe) => ({ recipe: recipe.id, rating: 2 as const }))
    await kitchen.open('#/cook/fried-egg-rice-bowl/3', { logs })
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Do not lift the lid.')
    const wrong = page.locator('details').filter({ has: page.getByText('Something wrong?') })
    await wrong.getByText('Something wrong?').click()
    await expect(wrong.locator('dt')).toHaveText(['The rice burned on the bottom'])
    await expect(wrong.locator('dd')).toContainText('keep the lid on until the rest is over')
    await page.goto('#/cook/fried-egg-rice-bowl/5')
    await expect(page.getByText('Step 5 of 7')).toBeVisible()
    await wrong.getByText('Something wrong?').click()
    await expect(wrong.locator('dt')).toHaveText(['The rice was gummy', 'The rice was hard in the middle', 'The rice burned on the bottom'])
  })

  test('nothing is offered before anything can have gone wrong', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/soft-scrambled-eggs/0', FRESH)
    await expect(page.getByRole('heading', { name: /Get everything out/ })).toBeVisible()
    await expect(page.getByText('Something wrong?')).toHaveCount(0)
  })

  test('nor for a dish past the First course, whose lines are not written yet', async ({ page, kitchen }) => {
    const marinara = recipeById('marinara-pasta')
    await kitchen.open('#/cook/marinara-pasta/3', { logs: pathTo(marinara, []).map((recipe) => ({ recipe: recipe.id, rating: 2 as const })) })
    await expect(page.getByText('Step 3 of')).toBeVisible()
    await expect(page.getByText('Something wrong?')).toHaveCount(0)
  })
})
