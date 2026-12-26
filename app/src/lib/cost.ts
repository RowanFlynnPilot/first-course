// Cooking cost vs. ordering cost. Cooking cost is the portion of each package
// a recipe actually uses, not what the first shop costs at checkout (that is
// grocery.ts).

import { INGREDIENTS, type IngredientId } from '../curriculum/ingredients'
import { RECIPES } from '../curriculum/recipes'
import type { Recipe, RecipeContent } from '../curriculum/types'
import { ratingsOf, type CookLog } from './progress'

// Delivery assumptions, applied to the in-app menu price. Tune these here.
export const SERVICE_FEE_RATE = 0.15
export const TIP_RATE = 0.18
export const DELIVERY_FEE_CENTS = 399

/** The prices the cook corrected. Anything not here costs the estimate in the curriculum. */
export interface Prices {
  /** What a package costs at the store, by ingredient. */
  readonly groceries: ReadonlyMap<IngredientId, number>
  /** What the menu charges for one serving, by recipe id. */
  readonly orders: ReadonlyMap<string, number>
}

/** No corrections: every price is the estimate. */
export const ESTIMATES: Prices = { groceries: new Map(), orders: new Map() }

/**
 * The one place a package price is read. A price the cook corrected replaces
 * the estimate everywhere, past cooks included: kept totals use today's prices.
 */
export function packagePriceCents(id: IngredientId, prices: Prices): number {
  return prices.groceries.get(id) ?? INGREDIENTS[id].package.priceCents
}

export function cookCostCents(content: RecipeContent, prices: Prices): number {
  const total = content.ingredients.reduce(
    (sum, { ingredientId, qty }) =>
      sum + (qty * packagePriceCents(ingredientId, prices)) / INGREDIENTS[ingredientId].package.units,
    0,
  )
  return Math.round(total)
}

export function cookCostPerServingCents(content: RecipeContent, prices: Prices): number {
  return Math.round(cookCostCents(content, prices) / content.servings)
}

/**
 * The most servings one cook counts as meals not ordered. Dinner is for one
 * or two: a six-serving ragù is not six delivered meals, however many lunches
 * the leftovers make.
 */
export const COUNTED_SERVINGS = 2

/** The servings a cook counts as meals not ordered: what the recipe makes, up to COUNTED_SERVINGS. */
export function countedServings(content: RecipeContent): number {
  return Math.min(content.servings, COUNTED_SERVINGS)
}

/** The one place a menu price is read, corrected like a package's. */
export function menuPriceCents(recipe: Recipe, prices: Prices): number {
  return prices.orders.get(recipe.id) ?? recipe.content.delivery.menuPriceCents
}

/**
 * One order covering the counted servings, with one delivery fee. A side is
 * added to an order you would place anyway, so it pays fees and tip but no
 * delivery fee of its own.
 */
export function orderCostCents(recipe: Recipe, prices: Prices): number {
  const food = menuPriceCents(recipe, prices) * countedServings(recipe.content)
  const deliveryFee = recipe.content.delivery.side ? 0 : DELIVERY_FEE_CENTS
  return Math.round(food * (1 + SERVICE_FEE_RATE + TIP_RATE)) + deliveryFee
}

export function orderCostPerServingCents(recipe: Recipe, prices: Prices): number {
  return Math.round(orderCostCents(recipe, prices) / countedServings(recipe.content))
}

/**
 * Ordering the counted servings, minus what cooking those servings costs.
 * Leftovers count for nothing either way: not as meals kept, not as cost.
 */
export function keptPerCookCents(recipe: Recipe, prices: Prices): number {
  const { content } = recipe
  const cookCost = (cookCostCents(content, prices) * countedServings(content)) / content.servings
  return orderCostCents(recipe, prices) - Math.round(cookCost)
}

/** Every cook keeps the same for its recipe, so the total is each recipe's kept times its cooks, Rough ones included. */
export function totalKeptCents(logs: readonly CookLog[], prices: Prices): number {
  return RECIPES.reduce((sum, recipe) => {
    const cooks = ratingsOf(recipe, logs).length
    return cooks === 0 ? sum : sum + cooks * keptPerCookCents(recipe, prices)
  }, 0)
}
