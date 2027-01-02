// The design: the shelf, the usual's dishes, the timer plate, the iPhone's own
// timer, the plated notice, the line-up, and the navy enamel night theme.

import type { Page } from '@playwright/test'
import { BADGE_PALETTE } from '../src/components/badgeSprites'
import { RECIPES } from '../src/curriculum/recipes'
import type { Seed } from './fakeSupabase'
import { cookNotice, expect, IPHONE, rateAndSave, SALAD_DONE, test } from './kitchen'

const MIDWAY: Seed = {
  logs: [
    { recipe: 'chopped-salad', rating: 2 },
    { recipe: 'chopped-salad', rating: 3 },
    { recipe: 'chopped-salad', rating: 2 },
    { recipe: 'soft-scrambled-eggs', rating: 2 },
    { recipe: 'grilled-cheese', rating: 1 },
    { recipe: 'sheet-pan-sausage', rating: 2 },
  ],
}

test.describe('the menu so far', () => {
  test('every recipe is a plate on the shelf, a link that names the recipe and its state', async ({ page, kitchen }) => {
    await kitchen.open('./', MIDWAY)
    const shelf = page.getByRole('region', { name: 'The menu so far' })
    await expect(shelf.getByRole('link')).toHaveCount(RECIPES.length)
    const first = shelf.getByRole('list', { name: /^First course/ })
    await expect(first).toHaveAccessibleName('First course 4 of 8 skills')
    await expect(first.getByRole('link', { name: 'Chopped salad with lemon vinaigrette: mastered' })).toBeVisible()
    await expect(first.getByRole('link', { name: 'Grilled cheese: rough so far' })).toBeVisible()
    await expect(first.getByRole('link', { name: 'Spaghetti aglio e olio: ready to cook' })).toBeVisible()
    await expect(shelf.getByRole('list', { name: /^The usual/ })).toHaveAccessibleName('The usual 0 of 7 cooked')
    await expect(shelf.getByRole('link', { name: 'Pad thai: locked' })).toBeVisible()
    await shelf.getByRole('link', { name: 'Grilled cheese: rough so far' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Grilled cheese' })).toBeVisible()
  })

  test('it sits after the chef and the suggestion: tonight’s dish comes first', async ({ page, kitchen }) => {
    await kitchen.open('./', MIDWAY)
    await expect(page.locator('.shelf')).toBeVisible()
    const order = await page.evaluate(() =>
      ['.chef-card', '.tray', '.shelf'].map((selector) => document.querySelector(selector)?.getBoundingClientRect().top ?? -1),
    )
    expect(order[0]).toBeLessThan(order[1] ?? 0)
    expect(order[1]).toBeLessThan(order[2] ?? 0)
  })

  test('each course heading carries a pip for every skill it teaches, yolk once learned', async ({ page, kitchen }) => {
    await kitchen.open('./', MIDWAY)
    const first = page.locator('section.section').filter({ has: page.getByRole('heading', { name: 'First course' }) })
    await expect(first.locator('.skill-pip')).toHaveCount(8)
    await expect(first.locator('.skill-pip-on')).toHaveCount(4)
    await expect(first.getByText('4 of 8 skills learned')).toBeVisible()
  })
})

test.describe('the usual on its plates', () => {
  // The yolk of the badge palette: only a dish drawn in color has it.
  const colored = (page: Page, name: string) =>
    page
      .getByRole('link', { name })
      .locator('.plate-dish path')
      .evaluateAll((paths, yolk) => paths.some((path) => path.getAttribute('fill') === yolk), BADGE_PALETTE.Y)

  test('each dish is drawn on its plate, grey until it is in reach, in color once it is', async ({ page, kitchen }) => {
    const everything = RECIPES.filter((recipe) => recipe.tier < 4).map((recipe) => ({ recipe: recipe.id, rating: 2 as const }))
    await kitchen.open('./', { logs: everything })
    const usual = page.locator('ul.usual .usual-item')
    await expect(usual).toHaveCount(7)
    for (const item of await usual.all()) await expect(item.locator('.plate-dish path').first()).toBeAttached()
    expect(await colored(page, 'Double smash burger with oven fries: ready to cook')).toBe(true)
    expect(await colored(page, 'Pad thai: locked')).toBe(false)
  })
})

test.describe('the timer plate', () => {
  test('its rim runs down, it says when it ends, and it turns ketchup when the time is up', async ({ page, kitchen }) => {
    await page.clock.install({ time: new Date('2026-10-03T18:00:00-05:00') })
    await kitchen.open('#/cook/sheet-pan-sausage/3', SALAD_DONE)
    await page.getByRole('button', { name: 'Start 15:00 timer' }).click()
    const plate = page.locator('.timer-plate')
    await expect(plate.locator('.timer-label')).toHaveText('Potatoes')
    await expect(plate.locator('.timer-ends')).toHaveText('Ends 6:15 PM')
    const offset = () => plate.locator('.timer-left').evaluate((circle) => parseFloat(getComputedStyle(circle).strokeDashoffset))
    const start = await offset()
    await page.clock.fastForward('07:30')
    await expect.poll(offset).toBeGreaterThan(start + 100)
    await page.clock.fastForward('08:00')
    await expect(plate).toHaveClass(/timer-plate-done/)
    await expect(plate.locator('.timer-ends')).toHaveCount(0)
    await expect(plate.locator('.timer-left')).toHaveCSS('stroke', 'rgb(196, 50, 31)')
    // The stop button keeps its name and its place in the timer.
    await expect(page.getByRole('timer').getByRole('button', { name: 'Clear timer' })).toBeVisible()
  })

  test('a long step gets a smaller plate', async ({ page, kitchen }) => {
    const long = RECIPES.flatMap((recipe) =>
      recipe.content.steps.map((step, index) => ({ recipe, index, step })),
    ).find(({ recipe, step }) => recipe.tier === 1 && step.timer !== null && step.text.length > 240)
    if (long === undefined) throw new Error('No First-course timed step is long enough to test')
    await kitchen.open(`#/cook/${long.recipe.id}/${long.index + 1}`, { logs: RECIPES.filter((recipe) => recipe.tier === 1).map((recipe) => ({ recipe: recipe.id, rating: 2 as const })) })
    await page.getByRole('button', { name: /^Start .* timer$/ }).click()
    await expect(page.locator('.timer-plate')).toHaveClass(/timer-plate-small/)
  })

  test('under reduced motion the rim steps rather than slides', async ({ page, kitchen }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await kitchen.open('#/cook/sheet-pan-sausage/3', SALAD_DONE)
    await page.getByRole('button', { name: 'Start 15:00 timer' }).click()
    await expect(page.locator('.timer-left')).toHaveCSS('transition-duration', '0s')
  })
})

test.describe('the iPhone’s own timer', () => {
  test.describe('on an iPhone', () => {
    test.use({ userAgent: IPHONE })

    test('a long timer offers the iPhone’s own, with the steps to set it up', async ({ page, kitchen }) => {
      await kitchen.open('#/cook/sheet-pan-sausage/3', SALAD_DONE)
      await page.getByRole('button', { name: 'Start 15:00 timer' }).click()
      const link = page.getByRole('link', { name: 'Also start the iPhone’s timer' })
      await expect(link).toHaveAttribute('href', /^shortcuts:\/\/run-shortcut\?name=First%20Course%20timer&input=text&text=(901|900|899)$/)
      await expect(page.getByText('Works once the shortcut is set up.')).toBeVisible()
      await page.getByText('First time? Set up the iPhone’s timer').click()
      await expect(page.getByText('First Course timer', { exact: true })).toBeVisible()
      await expect(page.getByText(/Tap minutes and choose seconds\./)).toBeVisible()
    })

    test('it can be set up on step 0, before anything is hot, only where a timer is long', async ({ page, kitchen }) => {
      await kitchen.open('#/cook/sheet-pan-sausage/0', SALAD_DONE)
      await expect(page.getByText('First time? Set up the iPhone’s timer')).toBeVisible()
      await page.goto('./#/cook/chopped-salad/0')
      await expect(page.getByText('Before you start')).toBeVisible()
      await expect(page.getByText(/^First time\?/)).toHaveCount(0)
    })
  })

  test.describe('on an iPad that says it is a Mac', () => {
    test.use({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15',
    })

    test('it offers the iPad’s timer', async ({ page, kitchen }) => {
      await kitchen.open('#/cook/sheet-pan-sausage/3', SALAD_DONE)
      await page.getByRole('button', { name: 'Start 15:00 timer' }).click()
      await expect(page.getByRole('link', { name: 'Also start the iPad’s timer' })).toBeVisible()
    })
  })

  test('elsewhere the page only says to set the phone’s own timer', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/sheet-pan-sausage/3', SALAD_DONE)
    await page.getByRole('button', { name: 'Start 15:00 timer' }).click()
    await expect(page.getByText(/Set your phone’s own timer to match\./)).toBeVisible()
    await expect(page.getByRole('link', { name: /Also start the/ })).toHaveCount(0)
    await expect(page.getByText(/^First time\?/)).toHaveCount(0)
  })
})

test.describe('the plated notice', () => {
  test('leads with the dish and the cooking, then the figures, what opened, and the kit last', async ({ page, kitchen }) => {
    await kitchen.open('#/cook/chopped-salad/log', {})
    await rateAndSave(page, 'Decent')
    const notice = cookNotice(page)
    await expect(notice).toBeFocused()
    const order = await notice.evaluate((element) =>
      ['.notice-cooked', '.notice-lines', '.notice-figures', '.notice-unlocked', '.notice-badges', '.notice-kit'].map(
        (selector) => element.querySelector(selector)?.getBoundingClientRect().top ?? -1,
      ),
    )
    expect(order.every((top) => top >= 0)).toBe(true)
    expect(order).toEqual(order.toSorted((a, b) => a - b))
    // The plate is the notice's own, 72 pixels, and the yolk lands on it.
    await expect(notice.locator('.notice-cooked .plate.plate-celebrate')).toHaveAttribute('width', '72')
    // Each recipe it opened is a row with its plate, named by the recipe alone.
    await expect(notice.getByRole('link', { name: 'Sheet-pan sausage and vegetables', exact: true })).toBeVisible()
  })
})

test.describe('the kitchen ladder', () => {
  test('six chefs stand side by side, feet on one line, the ranks ahead in silhouette', async ({ page, kitchen }) => {
    await kitchen.open('#/chef', MIDWAY)
    const ladder = page.getByRole('list').filter({ hasText: 'Level 18' })
    const sprites = ladder.locator('.sprite')
    await expect(sprites).toHaveCount(6)
    // Level 3, prep cook: four ranks ahead.
    await expect(ladder.locator('.sprite-silhouette')).toHaveCount(4)
    await expect(ladder.locator('.rung-current')).toContainText('Prep cook')
    const boxes = await sprites.evaluateAll((all) => all.map((sprite) => sprite.getBoundingClientRect()))
    const feet = new Set(boxes.map((box) => Math.round(box.bottom)))
    expect(feet.size).toBe(1)
    // It comes right after the record, before the badges.
    const top = (name: string) => page.getByRole('heading', { name, exact: true }).evaluate((h) => h.getBoundingClientRect().top)
    expect(await top('The kitchen ladder')).toBeLessThan(await top('Badges'))
    // The yolk bar marks the rank the chef holds.
    const bar = (selector: string) =>
      ladder.locator(selector).first().evaluate((rung) => getComputedStyle(rung, '::after').backgroundColor)
    expect(await bar('.rung-current')).toBe('rgb(245, 184, 28)')
    expect(await bar('.rung-ahead')).toBe('rgba(0, 0, 0, 0)')
  })
})

/**
 * Every visible piece of text on the page whose contrast with what is behind
 * it is under WCAG AA (4.5:1, or 3:1 for large text), as "text: ratio".
 * Disabled controls (faded) are exempt, as WCAG has it.
 */
async function lowContrast(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    type Rgba = [number, number, number, number]
    const parse = (color: string): Rgba => {
      const parts = color.match(/[\d.]+/g)?.map(Number) ?? []
      return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1]
    }
    const over = (top: Rgba, under: Rgba): Rgba => {
      const a = top[3]
      return [top[0] * a + under[0] * (1 - a), top[1] * a + under[1] * (1 - a), top[2] * a + under[2] * (1 - a), 1]
    }
    const background = (element: Element | null): Rgba => {
      if (element === null) return [255, 255, 255, 1]
      const own = parse(getComputedStyle(element).backgroundColor)
      if (own[3] === 1) return own
      const under = background(element.parentElement)
      return own[3] === 0 ? under : over(own, under)
    }
    const luminance = ([r, g, b]: Rgba) => {
      const channel = (value: number) => {
        const v = value / 255
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
    }
    const faded = (element: Element | null): boolean =>
      element !== null && (Number(getComputedStyle(element).opacity) < 1 || faded(element.parentElement))
    const failures: string[] = []
    for (const element of document.querySelectorAll('main *, main')) {
      if (element.closest('svg') !== null || element.closest('.visually-hidden') !== null) continue
      const text = [...element.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent ?? '')
        .join('')
        .trim()
      if (text === '' || (element as HTMLElement).offsetParent === null || faded(element)) continue
      const style = getComputedStyle(element)
      const ink = over(parse(style.color), background(element))
      const behind = background(element)
      const [light, dark] = [luminance(ink), luminance(behind)].sort((a, b) => b - a)
      const ratio = ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05)
      const size = parseFloat(style.fontSize)
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700)
      if (ratio < (large ? 3 : 4.5)) failures.push(`${text.slice(0, 40)}: ${ratio.toFixed(2)}`)
    }
    return failures
  })
}

const SCREENS = ['./', '#/recipe/sheet-pan-sausage', '#/cook/sheet-pan-sausage/3', '#/cook/sheet-pan-sausage/log', '#/shop', '#/chef', '#/kit', '#/pantry', '#/spices', '#/ready/sheet-pan-sausage', '#/stove']

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme === 'dark' ? 'navy enamel, by night' : 'enamel, by day'}`, () => {
    test.use({ colorScheme })

    test('every piece of text clears WCAG AA contrast on every screen', async ({ page, kitchen }) => {
      await kitchen.open('./', { ...MIDWAY, plan: ['sheet-pan-sausage'], checks: ['lemon'] })
      for (const route of SCREENS) {
        await page.goto(route)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        if (route.startsWith('#/cook/sheet-pan-sausage/3')) await page.getByRole('button', { name: 'Start 15:00 timer' }).click()
        expect(await lowContrast(page), route).toEqual([])
      }
      // The after-cook notice.
      await page.goto('#/cook/oven-fries-aioli/log')
      await rateAndSave(page, 'Decent')
      await expect(cookNotice(page)).toBeVisible()
      expect(await lowContrast(page), 'the after-cook notice').toEqual([])
    })
  })
}

test('by night, the page, the plates and the browser bar turn to navy enamel', async ({ page, kitchen }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await kitchen.open('./', MIDWAY)
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(13, 21, 49)')
  // A plate stays white enamel with a cobalt rim.
  await expect(page.locator('.tray .plate-rim')).toHaveCSS('fill', 'rgb(255, 255, 255)')
  await expect(page.locator('.tray .plate-rim')).toHaveCSS('stroke', 'rgb(29, 58, 158)')
  // The pixel chef stands on white enamel, where its ink outline reads.
  await expect(page.locator('.chef-card .sprite')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(page.locator('meta[name="theme-color"][media="(prefers-color-scheme: dark)"]')).toHaveAttribute('content', '#0d1531')
})
