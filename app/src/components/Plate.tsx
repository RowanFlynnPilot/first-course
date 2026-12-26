// The signature element: an enamel plate whose yolk grows with every good cook.
// A dish of the usual carries its dish in the well instead: grey while it is
// out of reach, in color once its skills are learned.

import type { Recipe } from '../curriculum/types'
import { goodCooks, MASTERED_COOKS, recipeState, type CookLog, type RecipeState } from '../lib/progress'
import { BADGE_PALETTE, LOCKED_PALETTE, SYMBOL_SIZE, usualDish } from './badgeSprites'
import { PixelShapes } from './PixelArt'

const STATE_LABELS: Record<RecipeState, string> = {
  locked: 'Locked',
  ready: 'Ready to cook',
  cooked: 'Cooked',
  mastered: 'Mastered',
}

/** The plate's drawing is 48 units across, whatever its size on screen. */
const UNITS = 48
const CENTER = UNITS / 2

export function Plate({
  state,
  goodCooks,
  size,
  celebrate = false,
  dish,
  label = STATE_LABELS[state],
  decorative = false,
}: {
  state: RecipeState
  goodCooks: number
  size: number
  celebrate?: boolean
  /** A dish of the usual: its art, drawn in the well in place of the yolk. */
  dish?: readonly string[]
  /** What a screen reader hears: the state, unless the plate names its recipe too. */
  label?: string
  /** Text beside it, or the link around it, already says what the plate shows. */
  decorative?: boolean
}) {
  // Radius 5, 8, 11 for one, two, three good cooks.
  const yolk = goodCooks === 0 ? 0 : 2 + 3 * Math.min(goodCooks, MASTERED_COOKS)
  return (
    <svg
      className={`plate plate-${state}${celebrate ? ' plate-celebrate' : ''}`}
      width={size}
      height={size}
      viewBox={`0 0 ${UNITS} ${UNITS}`}
      {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label })}
    >
      <circle className="plate-rim" cx={CENTER} cy={CENTER} r="21" />
      <circle className="plate-well" cx={CENTER} cy={CENTER} r="14" />
      {dish !== undefined ? (
        <Dish rows={dish} size={size} inReach={state !== 'locked'} />
      ) : (
        <>
          {state === 'cooked' && yolk === 0 && <circle className="plate-attempt" cx={CENTER} cy={CENTER} r="5" />}
          {yolk > 0 && <Yolk radius={yolk} />}
        </>
      )}
      {state === 'mastered' && <circle className="plate-mastered" cx={CENTER} cy={CENTER} r="17.5" />}
    </svg>
  )
}

/**
 * A yolk that reads as an egg: a darker crescent at its lower right, where the
 * light does not reach, and a small highlight at its upper left. The group is
 * what lands on a plate just cooked.
 */
function Yolk({ radius }: { radius: number }) {
  const top = radius * 0.8
  const shift = radius - top
  return (
    <g className="plate-yolk">
      <circle className="plate-yolk-shade" cx={CENTER} cy={CENTER} r={radius} />
      <circle className="plate-yolk-top" cx={CENTER - shift} cy={CENTER - shift} r={top} />
      <circle
        className="plate-yolk-shine"
        cx={CENTER - radius * 0.38}
        cy={CENTER - radius * 0.38}
        r={Math.max(1.2, radius * 0.2)}
      />
    </g>
  )
}

/**
 * A dish's pixel art in the well, at a whole number of screen pixels per art
 * pixel so it stays crisp: as large as fits inside the rim.
 */
function Dish({ rows, size, inReach }: { rows: readonly string[]; size: number; inReach: boolean }) {
  // Inside the rim is about 38 of the 48 units: the art takes up to 60% of the plate.
  const scale = Math.floor((size * 0.6) / SYMBOL_SIZE)
  if (scale < 1) throw new Error(`A ${size}-pixel plate is too small to draw a dish on`)
  // Centered on whole screen pixels (an even plate size), so no pixel straddles two.
  if (size % 2 !== 0) throw new Error(`A plate with a dish needs an even size, not ${size}`)
  const across = (scale * SYMBOL_SIZE * UNITS) / size
  return (
    <svg
      className="plate-dish"
      x={CENTER - across / 2}
      y={CENTER - across / 2}
      width={across}
      height={across}
      viewBox={`0 0 ${SYMBOL_SIZE} ${SYMBOL_SIZE}`}
      shapeRendering="crispEdges"
    >
      <PixelShapes rows={rows} palette={inReach ? BADGE_PALETTE : LOCKED_PALETTE} label="A dish of the usual" />
    </svg>
  )
}

/** A recipe's plate as its cooks left it, with its dish drawn on it if it is one of the usual. */
export function RecipePlate({
  recipe,
  logs,
  size,
  celebrate = false,
  named = false,
  decorative = false,
}: {
  recipe: Recipe
  logs: readonly CookLog[]
  size: number
  celebrate?: boolean
  /** The plate stands alone, so its label names the recipe as well as its state. */
  named?: boolean
  decorative?: boolean
}) {
  const state = recipeState(recipe, logs)
  const good = goodCooks(recipe, logs)
  // Cooked, but only Rough: the plate shows an outline, not a yolk, and its name says so.
  const words = state === 'cooked' && good === 0 ? 'Rough so far' : STATE_LABELS[state]
  return (
    <Plate
      state={state}
      goodCooks={good}
      size={size}
      celebrate={celebrate}
      dish={recipe.tier === 5 ? usualDish(recipe) : undefined}
      label={named ? `${recipe.title}: ${words.toLowerCase()}` : words}
      decorative={decorative}
    />
  )
}
