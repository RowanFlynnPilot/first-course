import type { EquipmentId } from './equipment'
import type { IngredientId } from './ingredients'
import type { TechniqueId } from './techniques'

export type Tier = 1 | 2 | 3 | 4 | 5

export type Track = 'foundations' | 'burgers-sandwiches' | 'pizza-pasta' | 'wok-curry'

export interface RecipeIngredient {
  readonly ingredientId: IngredientId
  /** In the ingredient's own unit. */
  readonly qty: number
  readonly prep: string | null
}

export interface Step {
  readonly text: string
  /** The reason behind the step. This is where the teaching happens. */
  readonly why: string | null
  /**
   * A timer where a clock is the right judge. The label names it on the
   * chips cook mode shows for timers running on other steps: "Rice 12:40".
   * `stirEvery` (seconds) is for a simmer the step says to stir on a
   * schedule: cook mode beeps softly and says "stir" each time, on whatever
   * step the cook has moved on to, while the timer runs.
   * `done` is what the cook does when it rings, shown on its chip and read
   * out with the ring, after "Rice: time is up.": a short imperative, at
   * most 90 characters, such as "Turn off its burner and leave the lid on."
   * Where the ring only asks for a look, it says the check ("Check it: the
   * sauce should coat a spoon.").
   */
  readonly timer: {
    readonly seconds: number
    readonly label: string
    readonly stirEvery?: number
    readonly done: string
  } | null
}

export interface Pairing {
  readonly wine: string
  /** The general rule this pairing demonstrates. */
  readonly principle: string
  readonly why: string
}

export interface RecipeContent {
  readonly servings: number
  readonly activeMinutes: number
  readonly totalMinutes: number
  readonly equipment: readonly EquipmentId[]
  readonly ingredients: readonly RecipeIngredient[]
  readonly steps: readonly Step[]
  /**
   * What you would have ordered instead, at its in-app menu price per serving.
   * A side rides on another order, so it carries no delivery fee of its own.
   */
  readonly delivery: { readonly label: string; readonly menuPriceCents: number; readonly side: boolean }
  /**
   * How to eat it again, for a recipe that makes more than two servings: the
   * cost counts two (lib/cost.ts), so the rest is leftovers. Its last step
   * says how to keep them (a lidded container, in the fridge within 2 hours,
   * 4 days); this says how to reheat them, safely and well. Null for one
   * that makes two or fewer.
   */
  readonly leftovers: { readonly reheat: string } | null
  readonly pairing: Pairing
  /** What a Nailed it cook of this recipe looks, smells, sounds or tastes like: 2 or 3 cues the log form shows beside the ratings, so the rating matches the plate. */
  readonly nailedIt: readonly string[]
  /** What commonly goes wrong, 3 to 5: the log form asks "What went wrong?" with these, and the next cook shows the fix on its step. */
  readonly troubles: readonly Trouble[]
}

/** One thing that commonly goes wrong with a recipe, and what to do differently next time. */
export interface Trouble {
  /** Permanent once shipped: a cook's log stores it (cook_logs.troubles). kebab-case, unique within the recipe. */
  readonly id: string
  /** What the cook saw, short, as they would say it: "The eggs went rubbery". */
  readonly sign: string
  /** What to do differently next time, an imperative: "Lift the pan off the heat sooner, while the curds still look wet." */
  readonly fix: string
  /** The step (1-based) whose screen shows the fix next time: the step where it is decided. */
  readonly step: number
  /**
   * What to do when it is happening, tonight: cook mode offers it under "Something wrong?" from `seen` on.
   * Written for the First course so far, like "Make it yours".
   */
  readonly now?: string
  /**
   * The step where the cook can first see it, when that is after the step that decides it: unrinsed rice
   * (step 1) is gummy only once the lid comes off (step 5), and until then "fluff it" would lift the lid.
   */
  readonly seen?: number
}

export interface Recipe {
  readonly id: string
  readonly title: string
  /** Tier 5 is "the usual": the dishes the whole menu builds toward. */
  readonly tier: Tier
  readonly track: Track
  readonly blurb: string
  readonly teaches: readonly TechniqueId[]
  readonly requires: readonly TechniqueId[]
  readonly content: RecipeContent
}
