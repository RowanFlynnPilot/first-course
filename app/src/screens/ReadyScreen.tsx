// "Get ready": everything one dish needs, on one screen. A new cook checks
// off the tools and staples this dish uses, not the whole kit and pantry, and
// what is left goes on a grocery list. The checks are the kit's and the
// pantry's own: nothing here is stored anywhere else.

import { Link, useParams } from 'react-router'
import { CheckRow } from '../components/CheckRow'
import { IngredientList } from '../components/IngredientList'
import { LockedPage } from '../components/LockedNotice'
import { MenuLink } from '../components/MenuLink'
import { PlanButton } from '../components/PlanButton'
import { usePageTitle } from '../components/usePageTitle'
import { useToday } from '../components/useNow'
import { EQUIPMENT } from '../curriculum/equipment'
import { INGREDIENTS, type IngredientId } from '../curriculum/ingredients'
import type { Recipe } from '../curriculum/types'
import { useKitchen } from '../kitchen'
import { hasKit, kitFor } from '../lib/kit'
import { cookable } from '../lib/progress'
import { groceryState, readyTonight, setInKit, setInPantry } from '../lib/shop'

export function ReadyScreen() {
  const { logs } = useKitchen()
  const { id } = useParams()
  if (id === undefined) throw new Error('Get ready route is missing its id')
  // The gate cook mode uses: there is nothing to get ready for a dish that cannot be cooked yet.
  const gate = cookable(id, logs)
  if (gate.content === null) return <LockedPage recipe={gate.recipe} logs={logs} />
  return <Ready recipe={gate.recipe} />
}

/** An ingredient as this dish uses it: "Large eggs" for three of them, "Lemon" for one. */
function named({ ingredientId, qty }: { ingredientId: IngredientId; qty: number }): string {
  const ingredient = INGREDIENTS[ingredientId]
  return ingredient.unit === 'each' && qty > 1 ? ingredient.plural : ingredient.name
}

function Ready({ recipe }: { recipe: Recipe }) {
  const { shop, onShopChange } = useKitchen()
  const today = useToday()
  usePageTitle(`Get ready: ${recipe.title}`)
  const tools = kitFor([recipe])
  const lines = recipe.content.ingredients
  const staples = lines.filter((line) => INGREDIENTS[line.ingredientId].staple)
  const toBuy = lines.filter((line) => !INGREDIENTS[line.ingredientId].staple)
  // Bought already (and still fresh): the food is in, whatever the pantry says.
  const bought = groceryState(recipe, shop, today) === 'fresh'
  const missingTools = tools.filter((tool) => !hasKit(tool, shop.kit))
  const missingFood = bought ? [] : lines.filter((line) => !shop.pantry.has(line.ingredientId))
  const ready = missingTools.length === 0 && readyTonight(recipe, shop, today)
  const planned = shop.plan.includes(recipe.id)

  return (
    <main className="page">
      <MenuLink />
      <h1 className="title">Get ready: {recipe.title}</h1>
      <p className="lede">
        Everything this dish needs, and nothing else. Check off what is already in your kitchen; the rest goes on a
        grocery list.
      </p>

      <section className="section">
        <h2 className="section-title">Tools</h2>
        <p className="section-note">
          {tools.length - missingTools.length} of {tools.length} in your kit
        </p>
        <ul className="checks">
          {tools.map((tool) => {
            // As on the kit screen: the box is this tool's own, and the note says when another does its job.
            const covered = !shop.kit.has(tool) && hasKit(tool, shop.kit)
            return (
              <CheckRow
                key={tool}
                checked={shop.kit.has(tool)}
                label={EQUIPMENT[tool].name}
                note={covered ? 'Something else in your kit does this job.' : undefined}
                onChange={(own) => setInKit(tool, own, onShopChange)}
                focusTarget={`ready-kit:${tool}`}
              />
            )
          })}
        </ul>
      </section>

      {staples.length > 0 && (
        <section className="section">
          <h2 className="section-title">Staples</h2>
          <p className="section-note">Things that keep, which you may have already.</p>
          <ul className="checks">
            {staples.map((line) => (
              <CheckRow
                key={line.ingredientId}
                checked={shop.pantry.has(line.ingredientId)}
                label={named(line)}
                note={INGREDIENTS[line.ingredientId].package.label}
                onChange={(have) => setInPantry(line.ingredientId, have, onShopChange)}
                focusTarget={`ready-pantry:${line.ingredientId}`}
              />
            ))}
          </ul>
        </section>
      )}

      {toBuy.length > 0 && (
        <section className="section">
          <h2 className="section-title">Bought for this dish</h2>
          <p className="section-note">{bought ? 'Groceries bought.' : 'Fresh things and whole packages: they go on the grocery list.'}</p>
          <IngredientList ingredients={toBuy} />
        </section>
      )}

      <section className="section">
        <h2 className="section-title">{ready ? 'Ready' : 'Still to get'}</h2>
        {ready ? (
          <>
            <p>You have everything it needs.</p>
            <div className="actions">
              <Link className="button" to={`/cook/${recipe.id}/0`}>
                Start cooking
              </Link>
            </div>
          </>
        ) : (
          <>
            <ul className="plain-list">
              {missingTools.map((tool) => (
                <li key={tool}>{EQUIPMENT[tool].name}</li>
              ))}
              {missingFood.map((line) => (
                <li key={line.ingredientId}>{named(line)}</li>
              ))}
            </ul>
            <p className="section-note">
              {planned
                ? 'They are on this week’s grocery list, tools included.'
                : 'Add the dish to this week, and they go on its grocery list, tools included.'}
            </p>
            <div className="actions">
              {planned && (
                <Link className="button" to="/shop">
                  Open the grocery list
                </Link>
              )}
              <PlanButton recipe={recipe} shop={shop} onShopChange={onShopChange} />
            </div>
          </>
        )}
      </section>
    </main>
  )
}
