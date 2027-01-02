// "Add to this week", on a recipe's page and on Get ready.

import { useState } from 'react'
import { Link } from 'react-router'
import type { Recipe } from '../curriculum/types'
import { boughtNote } from '../lib/freshness'
import { planRecipe, takeOffPlan, type Shop, type ShopChange } from '../lib/shop'
import { useToday } from './useNow'
import { useWrite } from './useWrite'
import { ErrorNotice, Saving } from './WriteStatus'

/**
 * "Add to this week": one batch per recipe on the plan, no servings scaling.
 * `ahead` when the recipe is still locked and the plan's cooks open it.
 */
export function PlanButton({
  recipe,
  shop,
  onShopChange,
  ahead = false,
}: {
  recipe: Recipe
  shop: Shop
  onShopChange: ShopChange
  ahead?: boolean
}) {
  const { busy, error, run } = useWrite()
  const planned = shop.plan.includes(recipe.id)
  const today = useToday()
  // The button only changes its name, so the status says the change landed.
  const [done, setDone] = useState('')

  function toggle() {
    void run(async () => {
      setDone('')
      if (planned) {
        await takeOffPlan(recipe.id, onShopChange)
        setDone('Taken off this week.')
      } else {
        await planRecipe(recipe.id, onShopChange)
        setDone('Added to this week.')
      }
    })
  }

  return (
    <>
      <button className="button button-quiet" type="button" aria-disabled={busy} onClick={toggle}>
        {planned ? 'Take off this week' : 'Add to this week'}
      </button>
      <Saving busy={busy} done={done} />
      {ahead && !planned && (
        <p className="plan-note">Everything that opens it is on this week’s plan, so it can go on the same shop.</p>
      )}
      {planned && (
        <p className="plan-note">
          On <Link to="/shop">this week’s plan</Link>.
          {shop.shopped.has(recipe.id) && ` ${sentence(boughtNote(recipe, shop.shoppedOn.get(recipe.id), today))}`}
        </p>
      )}
      <ErrorNotice error={error} />
    </>
  )
}

/** A plan note as a sentence: a full stop, unless it asks a question already ("Still have these?"). */
function sentence(note: string): string {
  return note.endsWith('?') ? note : `${note}.`
}
