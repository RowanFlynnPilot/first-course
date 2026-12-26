// The kitchen this phone last loaded, kept so the installed app opens in a
// store with no signal (Rowan's call, October 31, 2026). Kept per account in
// localStorage after every load and every change that lands (App.tsx): the
// cook log, the chef, the shop as Supabase has it (the plan, what is bought
// and when, the pantry, prices and the kit; the cart is kept on its own, in
// lib/cart.ts), the account's email, and when it was loaded.
//
// It is a copy, never the record: the app draws from it at once and then
// loads the kitchen as on any catch-up, and progress is still derived from
// the log it holds. Sign-out forgets it.
//
// Checked on the way in like the cart: anything malformed throws, with what
// is wrong, and is forgotten as it does. It is only a copy, and it is read
// before anything loads: left in place, it would throw on every open, online
// too, with no way out but deleting the app. A copy kept in another format
// (an older app wrote it) is not wrong, only no use: it is forgotten quietly.

import { FACIAL_HAIR, GLASSES, HAIR_COLORS, HAIR_STYLES, isIndexOf, SKIN_TONES } from '../components/chefSprites'
import { EQUIPMENT, type EquipmentId } from '../curriculum/equipment'
import { INGREDIENTS, type IngredientId } from '../curriculum/ingredients'
import { recipeById } from '../curriculum/recipes'
import type { Chef } from './chefs'
import { extraById, isExtraId, type ExtraId } from './extras'
import { localDateString, timeOfDay } from './format'
import type { CookLog } from './progress'
import type { Shop } from './shop'

/** The shop as Supabase has it: everything but the cart. */
export type ServerShop = Pick<Shop, 'plan' | 'shopped' | 'shoppedOn' | 'pantry' | 'prices' | 'kit'>

export interface Snapshot {
  /** When the kitchen was last loaded from Supabase, in milliseconds. What is on screen is as of then. */
  readonly loadedAt: number
  /** The account's email, for "Signed in on this phone as …" before the sign-in has been read. */
  readonly email: string | null
  /** Frozen, as every log array the app makes is (lib/progress.ts). */
  readonly logs: readonly CookLog[]
  /** null: the account has not named a chef. */
  readonly chef: Chef | null
  readonly shop: ServerShop
}

/** Bumped whenever what is kept changes shape. A copy in any other format is forgotten. */
const VERSION = 2

const PREFIX = 'first-course:kitchen:'
const key = (owner: string) => `${PREFIX}${owner}`

const DATE = /^\d{4}-\d{2}-\d{2}$/

function malformed(what: string): Error {
  return new Error(`The kitchen saved on this phone is malformed: ${what}`)
}

function listIn(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) throw malformed(`${what} is not a list`)
  return value as unknown[]
}

function stringIn(value: unknown, what: string): string {
  if (typeof value !== 'string') throw malformed(`${what} is not text`)
  return value
}

function recipeIdIn(value: unknown, what: string): string {
  return recipeById(stringIn(value, what)).id // throws on an id the menu no longer has
}

function ingredientIdIn(value: unknown, what: string): IngredientId {
  const id = stringIn(value, what)
  if (!Object.hasOwn(INGREDIENTS, id)) throw new Error(`${what} has an ingredient the menu no longer has: ${id}`)
  return id as IngredientId
}

function equipmentIdIn(value: unknown): EquipmentId {
  const id = stringIn(value, 'Your kit')
  if (!Object.hasOwn(EQUIPMENT, id)) throw new Error(`Your kit has equipment the menu no longer has: ${id}`)
  return id as EquipmentId
}

function pairIn(value: unknown, what: string): [unknown, unknown] {
  const pair = listIn(value, what)
  if (pair.length !== 2) throw malformed(`${what} is not a pair`)
  return [pair[0], pair[1]]
}

function cookLogIn(value: unknown): CookLog {
  if (value === null || typeof value !== 'object') throw malformed('a cook is not a cook')
  const { id, recipeId, cookedOn, rating, notes, troubles } = value as Record<string, unknown>
  const cook = stringIn(id, 'a cook’s id')
  if (rating !== 1 && rating !== 2 && rating !== 3) throw malformed(`cook ${cook} has rating ${String(rating)}`)
  const date = stringIn(cookedOn, `cook ${cook}’s date`)
  if (!DATE.test(date)) throw malformed(`cook ${cook} has no date`)
  const recipe = recipeById(recipeIdIn(recipeId, `cook ${cook}`))
  // Trouble ids are permanent (ids.test.ts), as in cookLogs.ts: one the recipe no longer has is a broken log.
  const wrong = listIn(troubles, `cook ${cook}’s troubles`).map((trouble) => {
    const known = stringIn(trouble, `a trouble of cook ${cook}`)
    if (!recipe.content.troubles.some((candidate) => candidate.id === known)) {
      throw malformed(`cook ${cook} has a trouble ${recipe.title} no longer has: ${known}`)
    }
    return known
  })
  return {
    id: cook,
    recipeId: recipe.id,
    cookedOn: date,
    rating,
    notes: stringIn(notes, `cook ${cook}’s notes`),
    troubles: Object.freeze(wrong),
  }
}

function indexIn<T extends readonly unknown[]>(options: T, value: unknown, what: string) {
  if (typeof value !== 'number' || !isIndexOf(options, value)) throw malformed(`the chef has ${what} ${String(value)}`)
  return value
}

function chefIn(value: unknown): Chef | null {
  if (value === null) return null
  if (typeof value !== 'object') throw malformed('the chef is not a chef')
  const chef = value as Record<string, unknown>
  const name = stringIn(chef.name, 'the chef’s name')
  if (name === '') throw malformed('the chef has no name')
  const slots = new Set<string>()
  const extras = listIn(chef.extras, 'the chef’s extras').map((extra): ExtraId => {
    const id = stringIn(extra, 'an extra')
    if (!isExtraId(id)) throw malformed(`the chef wears an unknown extra ${id}`)
    const { slot } = extraById(id)
    if (slots.has(slot)) throw malformed(`the chef wears two extras ${slot}`)
    slots.add(slot)
    return id
  })
  return {
    name,
    skin: indexIn(SKIN_TONES, chef.skin, 'skin'),
    hair: indexIn(HAIR_COLORS, chef.hair, 'hair'),
    hairStyle: indexIn(HAIR_STYLES, chef.hairStyle, 'hair style'),
    facialHair: indexIn(FACIAL_HAIR, chef.facialHair, 'facial hair'),
    glasses: indexIn(GLASSES, chef.glasses, 'glasses'),
    extras,
  }
}

function shopIn(stored: Record<string, unknown>): ServerShop {
  const plan = listIn(stored.plan, 'this week’s plan').map((id) => recipeIdIn(id, 'This week’s plan'))
  const shopped = listIn(stored.shopped, 'what is bought').map((id) => {
    const recipe = recipeIdIn(id, 'What is bought')
    if (!plan.includes(recipe)) throw malformed(`${recipe} is bought but not on the plan`)
    return recipe
  })
  const shoppedOn = listIn(stored.shoppedOn, 'the days things were bought').map((entry): [string, string] => {
    const [id, on] = pairIn(entry, 'a day something was bought')
    const recipe = recipeIdIn(id, 'The days things were bought')
    const day = stringIn(on, `the day ${recipe} was bought`)
    if (!shopped.includes(recipe) || !DATE.test(day)) throw malformed(`the day ${recipe} was bought`)
    return [recipe, day]
  })
  const prices = listIn(stored.prices, 'your prices').map((entry): [IngredientId, number] => {
    const [id, cents] = pairIn(entry, 'a price')
    const ingredient = ingredientIdIn(id, 'Your prices')
    if (typeof cents !== 'number' || !Number.isInteger(cents) || cents <= 0) throw malformed(`your price for ${ingredient}`)
    return [ingredient, cents]
  })
  const orders = listIn(stored.orders, 'your order prices').map((entry): [string, number] => {
    const [id, cents] = pairIn(entry, 'an order price')
    const recipe = recipeIdIn(id, 'Your order prices')
    if (typeof cents !== 'number' || !Number.isInteger(cents) || cents <= 0) throw malformed(`your order price for ${recipe}`)
    return [recipe, cents]
  })
  return {
    plan,
    shopped: new Set(shopped),
    shoppedOn: new Map(shoppedOn),
    pantry: new Set(listIn(stored.pantry, 'your pantry').map((id) => ingredientIdIn(id, 'Your pantry'))),
    prices: { groceries: new Map(prices), orders: new Map(orders) },
    kit: new Set(listIn(stored.kit, 'your kit').map(equipmentIdIn)),
  }
}

/** The kitchen this phone kept for an account, or null with none (or one in a format this app does not read). */
export function loadSnapshot(storage: Storage, owner: string): Snapshot | null {
  const text = storage.getItem(key(owner))
  if (text === null) return null
  try {
    const kept = kitchenIn(text)
    if (kept === null) storage.removeItem(key(owner))
    return kept
  } catch (cause) {
    storage.removeItem(key(owner))
    throw cause
  }
}

/** The kitchen in a stored copy, or null for one in another format. */
function kitchenIn(text: string): Snapshot | null {
  const stored = JSON.parse(text) as unknown
  if (stored === null || typeof stored !== 'object') throw malformed('it is not a kitchen')
  const fields = stored as Record<string, unknown>
  if (fields.version !== VERSION) return null
  const { loadedAt, email } = fields
  if (typeof loadedAt !== 'number' || !Number.isFinite(loadedAt)) throw malformed('it has no time it was loaded')
  if (email !== null && typeof email !== 'string') throw malformed('its email is not text')
  return {
    loadedAt,
    email,
    logs: Object.freeze(listIn(fields.logs, 'the cook log').map(cookLogIn)),
    chef: chefIn(fields.chef),
    shop: shopIn(fields),
  }
}

export function saveSnapshot(storage: Storage, owner: string, snapshot: Snapshot) {
  const { shop } = snapshot
  storage.setItem(
    key(owner),
    JSON.stringify({
      version: VERSION,
      loadedAt: snapshot.loadedAt,
      email: snapshot.email,
      logs: snapshot.logs,
      chef: snapshot.chef,
      plan: shop.plan,
      shopped: [...shop.shopped],
      shoppedOn: [...shop.shoppedOn],
      pantry: [...shop.pantry],
      prices: [...shop.prices.groceries],
      orders: [...shop.prices.orders],
      kit: [...shop.kit],
    }),
  )
}

/**
 * Forgets every kitchen this phone kept: on a sign-out, here or from another
 * device, no account is signed in here, and a signed-out phone keeps no one's
 * kitchen. The next sign-in loads its own.
 */
export function forgetSnapshots(storage: Storage) {
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index)).filter(
    (name): name is string => name?.startsWith(PREFIX) === true,
  )
  for (const name of keys) storage.removeItem(name)
}

/** "5:12 PM" for a load today, "Oct 30, 5:12 PM" for one before: when the kitchen on screen was loaded. */
export function asOf(loadedAt: number, now: number): string {
  const when = new Date(loadedAt)
  if (localDateString(when) === localDateString(new Date(now))) return timeOfDay(loadedAt)
  return `${when.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${timeOfDay(loadedAt)}`
}
