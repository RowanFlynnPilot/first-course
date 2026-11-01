// What the log form and the change-cook form ask about a cook, besides the
// rating: what a Nailed it cook of this recipe looks like, so the rating
// matches the plate, and what went wrong, so the next cook shows the fix on
// its step (CookScreen). Both come from the recipe's own data
// (`nailedIt`, `troubles` in recipes.ts).

import type { Recipe } from '../curriculum/types'
import type { Rating } from '../lib/progress'

/** "What Nailed it looks like": the recipe's cues, read before the cook picks a rating. */
export function NailedItCues({ recipe, id }: { recipe: Recipe; id: string }) {
  return (
    <div className="cues" id={id}>
      <p className="cues-title">What Nailed it looks like</p>
      <ul className="cues-list">
        {recipe.content.nailedIt.map((cue) => (
          <li key={cue}>{cue}</li>
        ))}
      </ul>
    </div>
  )
}

/**
 * "What went wrong?", once the rating says something did (Rough or Decent):
 * the recipe's troubles to check off, none required. A Nailed it cook has
 * nothing to fix, so the question is not asked and nothing is kept.
 */
export function TroublePicker({
  recipe,
  rating,
  value,
  onChange,
}: {
  recipe: Recipe
  rating: Rating | null
  value: readonly string[]
  onChange: (troubles: readonly string[]) => void
}) {
  if (rating === null || rating === 3) return null
  return (
    <fieldset className="troubles">
      <legend className="cues-title">What went wrong?</legend>
      <p className="section-note">Check off what happened, if anything. Next time, the fix shows on its step.</p>
      {recipe.content.troubles.map((trouble) => (
        <label key={trouble.id} className="check-label trouble">
          <input
            type="checkbox"
            checked={value.includes(trouble.id)}
            onChange={(event) =>
              onChange(event.target.checked ? [...value, trouble.id] : value.filter((id) => id !== trouble.id))
            }
          />
          <span className="row-title">{trouble.sign}</span>
        </label>
      ))}
    </fieldset>
  )
}

/** The notes field's words: a plan for next time, which comes back on step 0 as "Last time you wrote". */
export const NOTES_LABEL = 'One thing to do differently next time'
export const NOTES_PLACEHOLDER = 'Lift the pan off the heat sooner.'
