import { describe, expect, it } from 'vitest'
import { recipeById } from '../curriculum/recipes'
import { ESTIMATES } from './cost'
import { cookNotice } from './notice'
import type { CookLog, Rating } from './progress'

let counter = 0
function log(recipeId: string, rating: Rating): CookLog {
  counter += 1
  return { id: String(counter), recipeId, cookedOn: '2026-10-03', rating, notes: '', troubles: [] }
}

describe('the after-cook notice', () => {
  it('leads with the cooking, then the figures, on a first good cook', () => {
    const notice = cookNotice(recipeById('chopped-salad'), [], log('chopped-salad', 2), 'Remy', ESTIMATES)
    expect(notice).toMatchObject({ cookedId: 'chopped-salad', rating: 2 })
    expect(notice.cooking).toEqual(['Learned knife basics and seasoning to taste.'])
    expect(notice).toMatchObject({ xp: 180, xpBefore: 0, levelUp: 2, keptCents: 1676, standing: [] })
    // What opened up is a list of recipes, so the menu can link each one.
    expect(notice.readyNow.map((recipe) => recipe.id)).toEqual(['sheet-pan-sausage'])
    expect(notice).toMatchObject({ promotion: null, badges: ['first-cook'], usualUnlocked: [] })
  })

  it('says what a rough cook still owes', () => {
    const notice = cookNotice(recipeById('soft-scrambled-eggs'), [], log('soft-scrambled-eggs', 1), 'Remy', ESTIMATES)
    expect(notice).toMatchObject({ rating: 1, xp: 10, levelUp: null })
    expect(notice.cooking).toEqual(['Cook it again at Decent or better to learn heat control.'])
  })

  it('says where the fixes for what went wrong will show', () => {
    const salad = recipeById('chopped-salad')
    const [one, two] = [salad.content.troubles[0]!, salad.content.troubles.find((t) => t.step !== salad.content.troubles[0]!.step)!]
    const cooked = (troubles: string[]) => cookNotice(salad, [], { ...log('chopped-salad', 2), troubles }, 'Remy', ESTIMATES).cooking.at(-1)
    expect(cooked([one.id])).toBe(`Next time, the fix shows on step ${one.step}.`)
    const steps = [one.step, two.step].toSorted((a, b) => a - b)
    expect(cooked([two.id, one.id])).toBe(`Next time, the fixes show on steps ${steps[0]} and ${steps[1]}.`)
  })

  it('names the promotion with the chef’s name, after the cooking', () => {
    // 280 XP before; the next good cook crosses 300, which is level 3 and prep cook.
    const before = [log('chopped-salad', 2), log('soft-scrambled-eggs', 2)]
    const notice = cookNotice(recipeById('sheet-pan-sausage'), before, log('sheet-pan-sausage', 2), 'Remy', ESTIMATES)
    expect(notice.cooking).toEqual(['Learned roasting.'])
    expect(notice).toMatchObject({ xp: 100, levelUp: 3, promotion: 1, standing: ['Remy is promoted to prep cook.'] })
  })

  it('names what a good cook opened up', () => {
    const before = [log('chopped-salad', 2), log('soft-scrambled-eggs', 2)]
    const notice = cookNotice(recipeById('aglio-e-olio'), before, log('aglio-e-olio', 2), 'Remy', ESTIMATES)
    expect(notice.readyNow.map((recipe) => recipe.title)).toEqual(['Pasta with quick marinara', 'Pasta al limone'])
  })

  it('opens a Fourth-course recipe only once a Third-course skill it needs is learned', () => {
    // Carbonara needs saucing with pasta water, separating an egg (the aioli), and spooning off fat (the pan sauce).
    const before = ['chopped-salad', 'soft-scrambled-eggs', 'aglio-e-olio', 'pasta-al-limone', 'seared-chicken-thighs', 'oven-fries-aioli']
      .map((id) => log(id, 2))
    const notice = cookNotice(recipeById('chicken-pan-sauce'), before, log('chicken-pan-sauce', 2), 'Remy', ESTIMATES)
    expect(notice.readyNow.map((recipe) => recipe.id)).toContain('carbonara')
  })

  it('announces mastery and the end of XP for a recipe', () => {
    const eggs = recipeById('soft-scrambled-eggs')
    const two = [log(eggs.id, 2), log(eggs.id, 2)]
    const mastering = cookNotice(eggs, two, log(eggs.id, 3), 'Remy', ESTIMATES)
    expect(mastering.cooking).toContain('Soft scrambled eggs on toast is mastered.')
    // Its page now has "Make it yours": the notice links there. Not for a cook that masters nothing.
    expect(mastering.yours).toBe(true)
    expect(cookNotice(eggs, [], log(eggs.id, 3), 'Remy', ESTIMATES).yours).toBe(false)
    const five = [...two, log(eggs.id, 3), log(eggs.id, 3), log(eggs.id, 3)]
    // A Nailed it still beats one of the two Decents among the best five: tier 1, 30 for 20.
    expect(cookNotice(eggs, five, log(eggs.id, 3), 'Remy', ESTIMATES)).toMatchObject({ xp: 10, standing: [] })
    const nailedFive = Array.from({ length: 5 }, () => log(eggs.id, 3))
    expect(cookNotice(eggs, nailedFive, log(eggs.id, 3), 'Remy', ESTIMATES)).toMatchObject({
      xp: 0,
      standing: ['No XP this time: a recipe’s best 5 cooks count, and this one did not beat them.'],
    })
  })

  it('names an extra the cook just earned', () => {
    const before = [log('smash-cheeseburger', 2), log('smash-cheeseburger', 2), log('onion-melt', 2), log('onion-melt', 3)]
    const notice = cookNotice(recipeById('smash-cheeseburger'), before, log('smash-cheeseburger', 2), 'Remy', ESTIMATES)
    expect(notice.newExtras).toEqual(['red-clogs'])
  })

  it('makes a dish of the usual coming into reach its own moment, not a line', () => {
    // The double smash burger needs smashing burgers, caramelizing onions, and whisking an emulsion.
    const before = [log('smash-cheeseburger', 2), log('onion-melt', 2)]
    const notice = cookNotice(recipeById('oven-fries-aioli'), before, log('oven-fries-aioli', 2), 'Remy', ESTIMATES)
    expect(notice.usualUnlocked.map(({ recipe }) => recipe.id)).toEqual(['double-smash-burger'])
    // The road there comes with it: a skill for each it needs.
    expect(notice.usualUnlocked[0]?.road.map((step) => step.technique)).toEqual([...recipeById('double-smash-burger').requires])
    expect([...notice.cooking, ...notice.standing].some((line) => line.includes('Double smash burger'))).toBe(false)
    expect(notice.readyNow.some((recipe) => recipe.tier === 5)).toBe(false)
  })

  it('names only the badges this cook earned', () => {
    const before = [log('chopped-salad', 2)]
    const notice = cookNotice(recipeById('chopped-salad'), before, log('chopped-salad', 3), 'Remy', ESTIMATES)
    expect(notice.badges).toEqual(['nailed-it'])
    // The rating names itself; no line repeats the badge.
    expect([...notice.cooking, ...notice.standing].some((line) => line.includes('Nailed it'))).toBe(false)
    expect(notice.levelUp).toBeNull()
  })
})
