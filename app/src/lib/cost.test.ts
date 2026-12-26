import { describe, expect, it } from 'vitest'
import { INGREDIENTS, type IngredientId } from '../curriculum/ingredients'
import type { Recipe, RecipeContent } from '../curriculum/types'
import {
  cookCostCents,
  COUNTED_SERVINGS,
  DELIVERY_FEE_CENTS,
  ESTIMATES,
  keptPerCookCents,
  menuPriceCents,
  orderCostCents,
  packagePriceCents,
  SERVICE_FEE_RATE,
  TIP_RATE,
  totalKeptCents,
} from './cost'
import { recipeById } from '../curriculum/recipes'
import type { CookLog } from './progress'

const content: RecipeContent = {
  servings: 2,
  activeMinutes: 1,
  totalMinutes: 1,
  equipment: [],
  ingredients: [
    { ingredientId: 'eggs', qty: 4, prep: null },
    { ingredientId: 'butter', qty: 2, prep: null },
  ],
  steps: [{ text: 'Cook.', why: null, timer: null }],
  delivery: { label: 'Eggs', menuPriceCents: 1000, side: false },
  leftovers: null,
  pairing: { wine: 'Cava', principle: 'Bubbles cut richness', why: '' },
  nailedIt: [],
  troubles: [],
}

const made = (written: RecipeContent): Recipe => ({ ...recipeById('soft-scrambled-eggs'), id: 'dish', content: written })
const dish = made(content)

describe('cost', () => {
  it('charges only the share of each package the recipe uses', () => {
    const eggs = (4 * INGREDIENTS.eggs.package.priceCents) / INGREDIENTS.eggs.package.units
    const butter = (2 * INGREDIENTS.butter.package.priceCents) / INGREDIENTS.butter.package.units
    expect(cookCostCents(content, ESTIMATES)).toBe(Math.round(eggs + butter))
  })

  it('uses a price the cook corrected in place of the estimate, and only for that ingredient', () => {
    const prices = { ...ESTIMATES, groceries: new Map<IngredientId, number>([['eggs', 600]]) }
    expect(packagePriceCents('eggs', prices)).toBe(600)
    expect(packagePriceCents('butter', prices)).toBe(INGREDIENTS.butter.package.priceCents)
    const butter = (2 * INGREDIENTS.butter.package.priceCents) / INGREDIENTS.butter.package.units
    expect(cookCostCents(content, prices)).toBe(Math.round((4 * 600) / 12 + butter))
  })

  it('prices an order as every serving plus fees, tip and one delivery fee', () => {
    expect(orderCostCents(dish, ESTIMATES)).toBe(Math.round(2000 * (1 + SERVICE_FEE_RATE + TIP_RATE)) + DELIVERY_FEE_CENTS)
    expect(keptPerCookCents(dish, ESTIMATES)).toBe(orderCostCents(dish, ESTIMATES) - cookCostCents(content, ESTIMATES))
  })

  it('uses the menu price the cook corrected, with fees and tip on top, for that dish only', () => {
    const prices = { ...ESTIMATES, orders: new Map([['dish', 1500]]) }
    expect(menuPriceCents(dish, prices)).toBe(1500)
    expect(orderCostCents(dish, prices)).toBe(Math.round(3000 * (1 + SERVICE_FEE_RATE + TIP_RATE)) + DELIVERY_FEE_CENTS)
    expect(keptPerCookCents(dish, prices) - keptPerCookCents(dish, ESTIMATES)).toBe(Math.round(1000 * (1 + SERVICE_FEE_RATE + TIP_RATE)))
    const salad = recipeById('chopped-salad')
    expect(orderCostCents(salad, prices)).toBe(orderCostCents(salad, ESTIMATES))
  })

  it('prices a side as every serving plus fees and tip, with no delivery fee: it rides on another order', () => {
    const side = made({ ...content, delivery: { ...content.delivery, side: true } })
    expect(orderCostCents(side, ESTIMATES)).toBe(Math.round(2000 * (1 + SERVICE_FEE_RATE + TIP_RATE)))
    expect(orderCostCents(side, ESTIMATES)).toBe(orderCostCents(dish, ESTIMATES) - DELIVERY_FEE_CENTS)
    expect(keptPerCookCents(side, ESTIMATES)).toBe(orderCostCents(side, ESTIMATES) - cookCostCents(side.content, ESTIMATES))
    expect(recipeById('chopped-salad').content.delivery.side).toBe(true)
    expect(recipeById('oven-fries-aioli').content.delivery.side).toBe(true)
  })

  it('counts at most two servings as meals not ordered, against their share of the cook', () => {
    const big = made({ ...content, servings: 6 })
    expect(COUNTED_SERVINGS).toBe(2)
    expect(orderCostCents(big, ESTIMATES)).toBe(orderCostCents(dish, ESTIMATES))
    expect(keptPerCookCents(big, ESTIMATES)).toBe(orderCostCents(big, ESTIMATES) - Math.round(cookCostCents(big.content, ESTIMATES) / 3))
  })

  it('counts every cook toward what is kept, Rough ones included: you still did not order', () => {
    const rough: CookLog = { id: 'r', recipeId: 'chopped-salad', cookedOn: '2026-10-01', rating: 1, notes: '', troubles: [] }
    const salad = recipeById('chopped-salad')
    expect(totalKeptCents([rough], ESTIMATES)).toBe(keptPerCookCents(salad, ESTIMATES))
    expect(totalKeptCents([rough, { ...rough, id: 'd', rating: 2 }], ESTIMATES)).toBe(2 * keptPerCookCents(salad, ESTIMATES))
  })
})
