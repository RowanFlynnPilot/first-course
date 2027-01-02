// What one cook earned, for the menu to show once, plated: the dish and its
// rating, then what the cooking itself did (the skills learned, what a better
// cook would still teach, mastery), then the figures (XP, a new level, the
// money kept), then the recipes it opened and an extra it earned. It also
// holds the moments the menu stages around them (a level-up, a promotion, a
// dish of the usual coming into reach) and the badges it earned.

import { RECIPES } from '../curriculum/recipes'
import type { Recipe } from '../curriculum/types'
import { yoursFor } from '../curriculum/yours'
import { earnedBadges, type BadgeId } from './badges'
import { unlockedExtras, type ExtraId } from './extras'
import { keptPerCookCents, type Prices } from './cost'
import { listOf, skillList } from './format'
import { levelForXp, rankIndexForLevel, RANKS, totalXp, XP_COOKS_PER_RECIPE, type RankIndex } from './leveling'
import { lastTroubles, learnedTechniques, recipeState, skillRoad, type CookLog, type Rating, type SkillStep } from './progress'

export interface CookNotice {
  readonly cookedId: string
  readonly rating: Rating
  /** What the cooking did, in sentences: the notice leads with these. */
  readonly cooking: readonly string[]
  /** This cook mastered a recipe that has a "Make it yours": the notice links to its page. */
  readonly yours: boolean
  /** XP this cook earned: none when it did not beat the recipe's best cooks. */
  readonly xp: number
  /** XP before this cook, so the bar can fill from there. */
  readonly xpBefore: number
  /** The new level, when this cook reached one. */
  readonly levelUp: number | null
  /** Money not spent on delivery by cooking it. */
  readonly keptCents: number
  /** What the figures alone do not say: why no XP, a promotion. */
  readonly standing: readonly string[]
  /** The new rank, when this cook crossed into one. */
  readonly promotion: RankIndex | null
  /** Badges this cook earned. */
  readonly badges: readonly BadgeId[]
  /** Dishes of the usual whose skills are now all learned, each with the road there. Each one is its own moment, not a line. */
  readonly usualUnlocked: readonly { readonly recipe: Recipe; readonly road: readonly SkillStep[] }[]
  /** Course recipes this cook unlocked, which the menu links to. */
  readonly readyNow: readonly Recipe[]
  /** Extras this cook earned, which the menu offers to put on. */
  readonly newExtras: readonly ExtraId[]
}

export function cookNotice(
  recipe: Recipe,
  before: readonly CookLog[],
  log: CookLog,
  chefName: string,
  prices: Prices,
): CookNotice {
  const after = [...before, log]

  const cooking: string[] = []
  const hadLearned = learnedTechniques(before)
  const hasLearned = learnedTechniques(after)
  const newSkills = [...hasLearned].filter((technique) => !hadLearned.has(technique))
  if (newSkills.length > 0) cooking.push(`Learned ${skillList(newSkills)}.`)
  const stillUnlearned = recipe.teaches.filter((technique) => !hasLearned.has(technique))
  if (stillUnlearned.length > 0) {
    cooking.push(`Cook it again at Decent or better to learn ${skillList(stillUnlearned)}.`)
  }
  const mastered = recipeState(recipe, before) !== 'mastered' && recipeState(recipe, after) === 'mastered'
  if (mastered) cooking.push(`${recipe.title} is mastered.`)
  // What the cook checked off is why the next one goes better: say where the fixes will be.
  const steps = [...new Set(lastTroubles(recipe, [log]).map((trouble) => trouble.step))].toSorted((a, b) => a - b)
  if (steps.length === 1) cooking.push(`Next time, the fix shows on step ${steps[0]}.`)
  if (steps.length > 1) cooking.push(`Next time, the fixes show on steps ${listOf(steps.map(String))}.`)

  const xpBefore = totalXp(before)
  const xpAfter = totalXp(after)
  const levelBefore = levelForXp(xpBefore)
  const levelAfter = levelForXp(xpAfter)
  const rankAfter = rankIndexForLevel(levelAfter)
  const promoted = rankAfter > rankIndexForLevel(levelBefore)
  const standing: string[] = []
  if (xpAfter === xpBefore) {
    standing.push(`No XP this time: a recipe’s best ${XP_COOKS_PER_RECIPE} cooks count, and this one did not beat them.`)
  }
  if (promoted) standing.push(`${chefName} is promoted to ${RANKS[rankAfter].name.toLowerCase()}.`)

  const unlocked = RECIPES.filter(
    (other) => recipeState(other, before) === 'locked' && recipeState(other, after) !== 'locked',
  )
  const hadBadges = new Set(earnedBadges(before, prices))
  const hadExtras = new Set(unlockedExtras(before))

  return {
    cookedId: recipe.id,
    rating: log.rating,
    cooking,
    yours: mastered && yoursFor(recipe.id) !== null,
    xp: xpAfter - xpBefore,
    xpBefore,
    levelUp: levelAfter > levelBefore ? levelAfter : null,
    keptCents: keptPerCookCents(recipe, prices),
    standing,
    promotion: promoted ? rankAfter : null,
    badges: earnedBadges(after, prices).filter((id) => !hadBadges.has(id)),
    usualUnlocked: unlocked.filter((other) => other.tier === 5).map((other) => ({ recipe: other, road: skillRoad(other, after) })),
    readyNow: unlocked.filter((other) => other.tier !== 5),
    newExtras: unlockedExtras(after).filter((other) => !hadExtras.has(other)),
  }
}
