import { useEffect, useRef, useState, type RefObject } from 'react'
import { Link } from 'react-router'
import { BadgeArt } from '../components/BadgeArt'
import { PromotionBeat, UsualBeat } from '../components/Beats'
import { focusAfter, focusNext, useFocusTarget } from '../components/useFocusTarget'
import { useKeepMenuScroll } from '../components/menuScroll'
import { useNow } from '../components/useNow'
import { usePageTitle } from '../components/usePageTitle'
import { useWrite } from '../components/useWrite'
import { ErrorNotice, Saving } from '../components/WriteStatus'
import { ChefSprite } from '../components/ChefSprite'
import { RecipePlate } from '../components/Plate'
import { Shelf, SkillMeter } from '../components/Shelf'
import { XpBar } from '../components/XpBar'
import { EQUIPMENT } from '../curriculum/equipment'
import { RECIPES, recipeById } from '../curriculum/recipes'
import type { Recipe, Tier } from '../curriculum/types'
import { badgeById } from '../lib/badges'
import { updateChef, type Chef } from '../lib/chefs'
import { clearCooking, cooksInProgress, cooksSince, type Cooking } from '../lib/cooking'
import { cookCostPerServingCents, orderCostPerServingCents, totalKeptCents } from '../lib/cost'
import { extraById, wornExtras, type ExtraId } from '../lib/extras'
import { cookBy, dayName } from '../lib/freshness'
import { FRIED_RICE, LEFTOVER_DAYS, leftoversOf, loadEaten, makesRice, markEaten } from '../lib/leftovers'
import {
  COURSE_NAMES,
  formatCents,
  formatCookedOn,
  formatDeployed,
  formatMinutes,
  inSentence,
  listOf,
  localDateString,
  plural,
  readyAt,
  timeOfDay,
} from '../lib/format'
import { deployedAt } from '../lib/deploy'
import { hasKit, kitByCourse, missingKit } from '../lib/kit'
import { levelForXp, rankIndexForLevel, RANKS, totalXp, type RankIndex } from '../lib/leveling'
import type { CookNotice } from '../lib/notice'
import {
  goodCooks,
  lastCooked,
  learnedTechniques,
  courseProgress,
  missingTechniques,
  nextRecipe,
  recipeState,
  ratingLabel,
  rowNote,
  type CookLog,
  type SkillStep,
} from '../lib/progress'
import {
  addAllToKit,
  boughtGroceries,
  groceryState,
  markFrozen,
  moveToFridge,
  planRecipe,
  readyTonight,
  shopForAgain,
  stillHave,
  type Shop,
  type ShopChange,
} from '../lib/shop'
import { currentStreak, type Streak } from '../lib/streak'
import { clearTimers, loadTimers, shownTimers } from '../lib/timers'
import { useKitchen } from '../kitchen'

const COURSES: readonly Tier[] = [1, 2, 3, 4]

type Moment = { kind: 'promotion'; rank: RankIndex } | { kind: 'usual'; recipe: Recipe; road: readonly SkillStep[] }

/** The full-screen moments a cook earned, in the order they play: the promotion, then each dish of the usual. */
function momentsOf(notice: CookNotice | null): Moment[] {
  if (notice === null) return []
  return [
    ...(notice.promotion === null ? [] : [{ kind: 'promotion' as const, rank: notice.promotion }]),
    ...notice.usualUnlocked.map((unlocked) => ({ kind: 'usual' as const, ...unlocked })),
  ]
}

export function MenuScreen({ notice }: { notice: CookNotice | null }) {
  const { userId, email, chef, logs, shop, onChefSaved, onShopChange, onSignOut } = useKitchen()
  // A new chef lands here from the create form: focus comes to the app's name (NameChefScreen).
  const wordmark = useFocusTarget<HTMLHeadingElement>('menu-title')
  usePageTitle(null)
  // Each course counts only the kit it adds, as the kit screen files it, so the numbers agree.
  const newKit = kitByCourse()
  const usual = RECIPES.filter((recipe) => recipe.tier === 5)
  const xp = totalXp(logs)
  const level = levelForXp(xp)
  const rank = rankIndexForLevel(level)
  // The time where the cook is standing, kept current: the streak counts weeks by the local date, and
  // the card says when dinner would be ready.
  const now = useNow()
  const today = localDateString(new Date(now))
  // Bought meat keeps only days: the one to cook soonest comes first, and what is not ready tonight after.
  const bought = boughtGroceries(shop, today)
  const away = weeksAway(logs, today)
  // Back after weeks away, the card offers an easy way back in, unless the cook has a week planned already.
  const comeback = away !== null && shop.plan.length === 0 ? easyToRestart(logs, shop, today) : null
  const next = comeback ?? nextRecipe(logs, shop.plan, bought, today)
  const streak = currentStreak(logs, today)

  // Each moment holds the screen until the cook moves on. The menu's own
  // celebration (the level hop, the XP bar, the yolk) plays after the last one.
  const moments = momentsOf(notice)
  const [seen, setSeen] = useState(0)
  const moment = moments[seen]
  const settled = moment === undefined
  // Once the moments are over, focus goes to what the cook earned, so a
  // screen reader reads it rather than the wordmark.
  const noticeRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (settled && notice !== null) noticeRef.current?.focus()
  }, [settled, notice])
  const signOut = useWrite()
  useKeepMenuScroll()
  // The usual leads the menu once one of its dishes is in reach; until then the courses come first,
  // so a beginner meets what they can cook before seven locked plates (Rowan's call, October 9, 2026).
  const usualFirst = usual.some((recipe) => recipeState(recipe, logs) !== 'locked')
  const usualSection = (
    <section className="section">
      <h2 className="section-title">{COURSE_NAMES[5]}</h2>
      <p className="section-note">
        {usual.every((recipe) => recipeState(recipe, logs) === 'mastered')
          ? 'What you used to order. You have mastered every one of them.'
          : `What you order now. Everything ${usualFirst ? 'below' : 'above'} builds toward cooking these.`}
      </p>
      <ul className="usual">
        {usual.map((recipe) => {
          const state = recipeState(recipe, logs)
          const have = recipe.requires.length - missingTechniques(recipe, logs).length
          return (
            <li key={recipe.id}>
              <Link className="usual-item" to={`/recipe/${recipe.id}`}>
                <RecipePlate recipe={recipe} logs={logs} size={56} />
                <span className="usual-title">{recipe.title}</span>
                <span className="row-note">
                  {state === 'locked'
                    ? `${have} of ${plural(recipe.requires.length, 'skill', 'skills')} learned`
                    : rowNote(recipe, logs)}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )

  return (
    <>
      {/* Inert behind a full-screen moment: hidden from screen readers, and out of reach of Tab. */}
      <main className="page" inert={!settled}>
        <header className="masthead">
          <h1 className="wordmark" ref={wordmark} tabIndex={-1}>
            First Course
          </h1>
          <p className="kept">
            <strong>{formatCents(totalKeptCents(logs, shop.prices))}</strong> kept by cooking
          </p>
        </header>

        <Link
          className={notice !== null && notice.levelUp !== null && settled ? 'chef-card chef-card-levelup' : 'chef-card'}
          to="/chef"
        >
          <ChefSprite rank={rank} look={chef} extras={wornExtras(chef.extras, logs)} scale={3} idle decorative />
          <span>
            <span className="row-title">{chef.name}</span>
            <span className="row-note chef-level">
              Level {level} {RANKS[rank].name.toLowerCase()}
            </span>
            <XpBar key={settled ? 'settled' : 'waiting'} xp={xp} fromXp={notice === null ? null : notice.xpBefore} />
            <StreakLine streak={streak} />
          </span>
        </Link>

        {/* Not a live region: focus moves to it once the moments are over, which reads it, and a status read
            it again, whole, on every change inside it ("Wearing it."). */}
        {notice !== null && (
          <CookedNotice
            notice={notice}
            settled={settled}
            noticeRef={noticeRef}
            userId={userId}
            chef={chef}
            logs={logs}
            shop={shop}
            onChefSaved={onChefSaved}
            onShopChange={onShopChange}
          />
        )}

        <Resume userId={userId} logs={logs} now={now} />

        {logs.length === 0 && <FirstSteps shop={shop} dish={next} today={today} />}
        {away !== null && <WelcomeBack logs={logs} weeks={away} />}

        {/* Keyed by the dish, so a button busy for one suggestion is not busy for the next. */}
        <UpNext
          key={next.id}
          recipe={next}
          restart={comeback !== null}
          plan={!shop.plan.includes(next.id) ? null : shop.shopped.has(next.id) ? 'bought' : 'planned'}
          logs={logs}
          shop={shop}
          now={now}
          onShopChange={onShopChange}
        />
        <Tonight except={next} logs={logs} shop={shop} now={now} today={today} />
        <Leftovers userId={userId} logs={logs} today={today} />
        {/* After what to cook tonight, which is what the menu is opened for (Rowan's call, December 26, 2026). */}
        <Shelf logs={logs} />

        <nav className="quick-links" aria-label="Shopping, kit, spices, and the stove">
          <Link to="/shop">{shop.plan.length === 0 ? 'This week' : `This week (${shop.plan.length})`}</Link>
          <Link to="/pantry">Pantry</Link>
          <Link to="/kit">Kit</Link>
          <Link to="/spices">Spices</Link>
          <Link to="/stove">Stove</Link>
        </nav>

        {usualFirst && usualSection}

        {COURSES.map((tier) => {
          const { recipes, skills, learned } = courseProgress(tier, logs)
          const toGet = (newKit.find((course) => course.tier === tier)?.items ?? []).filter((id) => !hasKit(id, shop.kit)).length
          // A course with every recipe mastered folds away, so what is still open is not 3,000 pixels down.
          const done = recipes.every((recipe) => recipeState(recipe, logs) === 'mastered')
          // Courses are gates: a course opens as the skills of the one before it are learned.
          const shut = recipes.every((recipe) => recipeState(recipe, logs) === 'locked')
          const rows = (
            <ul className="rows">
              {recipes.map((recipe) => (
                <RecipeRow key={recipe.id} recipe={recipe} logs={logs} />
              ))}
            </ul>
          )
          return (
            <section className="section" key={tier}>
              <h2 className="section-title">{COURSE_NAMES[tier]}</h2>
              <SkillMeter tier={tier} logs={logs} />
              <p className="section-note">
                {learned.length} of {skills.length} skills learned
                {/* Until anything is checked off, a count would say a kitchen with pans needs 25 things. */}
                {shop.kit.size === 0
                  ? tier === 1 && (
                      <>
                        {'. '}
                        <Link to="/kit">Check your kit</Link>
                      </>
                    )
                  : toGet > 0 && (
                      <>
                        {'. '}
                        <Link to="/kit">
                          Kit: {tier === 1 ? plural(toGet, 'thing', 'things') : plural(toGet, 'new thing', 'new things')} to get
                        </Link>
                      </>
                    )}
              </p>
              {shut && tier > 1 && (
                <p className="section-note">
                  Opens as you learn {COURSE_NAMES[(tier - 1) as Tier].toLowerCase()} skills. Each recipe below says
                  which it needs.
                </p>
              )}
              {done ? (
                <details className="course-done">
                  <summary>All {recipes.length} recipes mastered</summary>
                  {rows}
                </details>
              ) : (
                rows
              )}
            </section>
          )
        })}

        {!usualFirst && usualSection}

        <footer className="footer">
          {/* Whose kitchen this is, and that Sign out is for this phone only (scope 'local' in App.tsx). */}
          {email !== null && <p className="row-note">Signed in on this phone as {email}</p>}
          <button
            className="link-button"
            type="button"
            aria-disabled={signOut.busy}
            onClick={() => void signOut.run(onSignOut)}
          >
            Sign out
          </button>
          <Saving busy={signOut.busy} />
          <ErrorNotice error={signOut.error} />
          {/* Which deploy this phone is running: an app left open updates itself here, on the menu (lib/deploy.ts). */}
          <p className="row-note">Version of {formatDeployed(deployedAt())}</p>
        </footer>
      </main>

      {moment?.kind === 'promotion' && (
        <PromotionBeat
          chef={chef}
          extras={wornExtras(chef.extras, logs)}
          rank={moment.rank}
          last={seen === moments.length - 1}
          onDone={() => setSeen(seen + 1)}
        />
      )}
      {moment?.kind === 'usual' && (
        <UsualBeat
          key={moment.recipe.id}
          recipe={moment.recipe}
          road={moment.road}
          last={seen === moments.length - 1}
          onDone={() => setSeen(seen + 1)}
        />
      )}
    </>
  )
}

/**
 * What the cook just logged earned, plated: the dish on its plate with the
 * rating beside it, then what the cooking did (lib/notice.ts), then the
 * figures, the recipes it opened, an extra, the badges, and last, quietly,
 * the kit it used.
 */
function CookedNotice({
  notice,
  settled,
  noticeRef,
  userId,
  chef,
  logs,
  shop,
  onChefSaved,
  onShopChange,
}: {
  notice: CookNotice
  /** The full-screen moments are over: the yolk can land and the badges pop. */
  settled: boolean
  noticeRef: RefObject<HTMLDivElement | null>
  userId: string
  chef: Chef
  logs: readonly CookLog[]
  shop: Shop
  onChefSaved: (chef: Chef) => void
  onShopChange: ShopChange
}) {
  const recipe = recipeById(notice.cookedId)
  return (
    // Not a live region: focus moves to it once the moments are over, which reads it, and a status read
    // it again, whole, on every change inside it ("Wearing it.").
    <div className="notice" role="region" aria-label="This cook" ref={noticeRef} tabIndex={-1}>
      <div className="notice-plated">
        <div className="notice-cooked">
          <RecipePlate recipe={recipe} logs={logs} size={72} celebrate={settled} />
          <p className="notice-dish">
            <span className="notice-dish-name">{recipe.title}</span>
            <span className="visually-hidden">: </span>
            <span className="notice-rating">{ratingLabel(notice.rating)}</span>
          </p>
        </div>
        {notice.cooking.length > 0 && (
          <ul className="notice-lines">
            {notice.cooking.map((line) => (
              <li key={line} className="notice-line">
                {line}
              </li>
            ))}
          </ul>
        )}
        {notice.yours && (
          <Link className="notice-link" to={`/recipe/${recipe.id}`}>
            Its page now says how to make it yours
          </Link>
        )}
        <dl className="notice-figures">
          <div>
            <dt>XP</dt>
            <dd>+{notice.xp.toLocaleString()}</dd>
          </div>
          {notice.levelUp !== null && (
            <div>
              <dt>Level</dt>
              <dd>{notice.levelUp}</dd>
            </div>
          )}
          <div>
            <dt>Kept</dt>
            <dd>{formatCents(notice.keptCents)}</dd>
          </div>
        </dl>
        {notice.standing.length > 0 && (
          <ul className="notice-lines">
            {notice.standing.map((line) => (
              <li key={line} className="notice-line">
                {line}
              </li>
            ))}
          </ul>
        )}
        {notice.readyNow.length > 0 && (
          <>
            <p className="notice-sub" id="notice-ready">
              Now ready to cook
            </p>
            <ul className="rows notice-unlocked" aria-labelledby="notice-ready">
              {notice.readyNow.map((other) => (
                <li key={other.id}>
                  <Link className="unlocked-row" to={`/recipe/${other.id}`}>
                    <RecipePlate recipe={other} logs={logs} size={36} decorative />
                    <span className="row-title">{other.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        {notice.newExtras.length > 0 && (
          <ul className="notice-lines">
            {notice.newExtras.map((id) => (
              <NewExtra key={id} id={id} userId={userId} chef={chef} logs={logs} onChefSaved={onChefSaved} />
            ))}
          </ul>
        )}
        {notice.badges.length > 0 && (
          <ul className="notice-badges">
            {notice.badges.map((id) => (
              <li key={id} className={settled ? 'badge-pop' : undefined}>
                <BadgeArt id={id} earned scale={3} />
                <span className="row-note">{badgeById(id).name}</span>
              </li>
            ))}
          </ul>
        )}
        <CookedWithKit recipe={recipe} shop={shop} onShopChange={onShopChange} />
      </div>
    </div>
  )
}

function StreakLine({ streak }: { streak: Streak }) {
  if (streak.weeks === 0) return null
  return (
    <span className="row-note streak">
      {streak.weeks}-week cooking streak{streak.needsThisWeek ? '. Cook this week to keep it.' : ''}
    </span>
  )
}

/**
 * Before the first cook, the way to the first dinner, each step checked off
 * as it is done. It is about the one dish on the card, not the whole kitchen
 * (Rowan's call, January 2, 2027): Get ready asks only for what that dish
 * uses, so night one is not an inventory of thirty tools.
 */
function FirstSteps({ shop, dish, today }: { shop: Shop; dish: Recipe; today: string }) {
  const tools = missingKit([dish], shop.kit).length === 0
  const food = readyTonight(dish, shop, today)
  const name = inSentence(dish.title)
  const steps = [
    {
      // Its tools are checked off, and its food is in or on a list.
      done: tools && (food || shop.plan.includes(dish.id)),
      to: `/ready/${dish.id}`,
      text: `See what ${name} needs, and check off what you have`,
    },
    { done: tools && food, to: '/shop', text: 'Shop for what is missing' },
    { done: false, to: tools && food ? `/cook/${dish.id}/0` : null, text: 'Cook it, then log how it went' },
  ]
  // Everything but the cooking is done: the card under this says "Start cooking", and a list would only push it down.
  const setUp = tools && food
  return (
    <section className="section">
      <h2 className="section-title">Where to start</h2>
      {setUp ? (
        <p className="section-note">You are set up. Cook tonight’s dish, then log how it went.</p>
      ) : (
        <ol className="first-steps">
          {steps.map((step) => (
            <li key={step.text} className={step.done ? 'first-step-done' : undefined}>
              {step.to === null ? step.text : <Link to={step.to}>{step.text}</Link>}
              {step.done && <span className="row-note">Done</span>}
            </li>
          ))}
        </ol>
      )}
      <p className="row-note">
        New to this stove? <Link to="/stove">Know your stove</Link> takes ten minutes, water, and no food.
      </p>
      {!installed() && (
        <p className="row-note">
          On a phone, add this page to your home screen, so it opens full screen like an app: in Safari, tap Share,
          then “Add to Home Screen”; in Chrome, open the menu, then “Add to Home screen”.
        </p>
      )}
    </section>
  )
}

/** Opened from the home screen, where it runs full screen with no browser around it. */
function installed(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
}

/** A new extra from this cook: put it on right here when its slot is free. */
function NewExtra({
  id,
  userId,
  chef,
  logs,
  onChefSaved,
}: {
  id: ExtraId
  userId: string
  chef: Chef
  logs: readonly CookLog[]
  onChefSaved: (chef: Chef) => void
}) {
  const { busy, error, run } = useWrite()
  const wearingRef = useFocusTarget<HTMLSpanElement>(`extra:${id}`)
  const extra = extraById(id)
  const wearing = chef.extras.includes(id)
  // Only an extra still worn holds its slot: one chosen and since lost (a deleted cook) leaves it free.
  const slotTaken = wornExtras(chef.extras, logs).some((other) => other !== id && extraById(other).slot === extra.slot)
  return (
    <li className="notice-line">
      New extra for {chef.name}: {extra.name}.{' '}
      {wearing ? (
        <span ref={wearingRef} tabIndex={-1}>
          Wearing it.
        </span>
      ) : slotTaken ? (
        <Link to="/chef/edit">Swap it in</Link>
      ) : (
        <button
          className="link-button"
          type="button"
          aria-disabled={busy}
          onClick={() =>
            void run(() =>
              focusAfter(`extra:${id}`, async () =>
                // An extra chosen and no longer earned may hold the slot: one per slot, so this one replaces it.
                onChefSaved(
                  await updateChef(userId, {
                    ...chef,
                    extras: [...chef.extras.filter((other) => extraById(other).slot !== extra.slot), id],
                  }),
                ),
              ),
            )
          }
        >
          Wear it
        </button>
      )}
      <Saving busy={busy} />
      <ErrorNotice error={error} />
    </li>
  )
}

/**
 * After a cook, the tools it used that are not checked off in the kit, with one
 * tap to add them: the cook plainly owns them now, and the kit counts on the
 * menu should say so.
 */
function CookedWithKit({ recipe, shop, onShopChange }: { recipe: Recipe; shop: Shop; onShopChange: ShopChange }) {
  const { busy, error, run } = useWrite()
  const [added, setAdded] = useState<number | null>(null)
  const addedRef = useFocusTarget<HTMLSpanElement>('kit-added')
  const missing = missingKit([recipe], shop.kit)
  if (added !== null) {
    return (
      <div className="notice-line notice-kit">
        <span ref={addedRef} tabIndex={-1}>
          Added {plural(added, 'thing', 'things')} to <Link to="/kit">your kit</Link>.
        </span>
      </div>
    )
  }
  if (missing.length === 0) return null
  return (
    <div className="notice-line notice-kit">
      {missing.length <= 3
        ? `You cooked with ${listOf(missing.map((id) => inSentence(EQUIPMENT[id].name)))}, not checked off in your kit.`
        : `You cooked with ${missing.length} things not checked off in your kit.`}{' '}
      <button
        className="link-button"
        type="button"
        aria-disabled={busy}
        onClick={() =>
          void run(() =>
            focusAfter('kit-added', async () => {
              await addAllToKit(missing, onShopChange)
              setAdded(missing.length)
            }),
          )
        }
      >
        Add {missing.length === 1 ? 'it' : 'them'} to your kit
      </button>
      <Saving busy={busy} />
      <ErrorNotice error={error} />
    </div>
  )
}

/**
 * The cooks in progress on this phone, when the app closed in the middle of
 * them (lib/cooking.ts): the way back to each one's step, with any timer
 * still on, or, once its last step was done, to logging it. The latest first.
 */
function Resume({ userId, logs, now }: { userId: string; logs: readonly CookLog[]; now: number }) {
  // Counts the cooks let go here, so the list is read again.
  const [, setLetGo] = useState(0)
  const cooks = cooksInProgress(localStorage, userId, now).filter((cooking) => {
    const recipe = recipeById(cooking.recipeId)
    // A catch-up can lock it again (a cook deleted elsewhere): its screen would only say so. Logged
    // since it began (on another device, say): asking here would log it twice.
    return (
      recipeState(recipe, logs) !== 'locked' &&
      cooksSince(logs, recipe.id, localDateString(new Date(cooking.at))) <= cooking.cooksBefore
    )
  })
  return cooks.map((cooking) => (
    <ResumeCard
      key={cooking.recipeId}
      userId={userId}
      cooking={cooking}
      now={now}
      onLetGo={() => setLetGo((count) => count + 1)}
    />
  ))
}

function ResumeCard({ userId, cooking, now, onLetGo }: { userId: string; cooking: Cooking; now: number; onLetGo: () => void }) {
  const recipe = recipeById(cooking.recipeId)
  // A recipe revised mid-cook can have fewer steps now.
  const step = cooking.step === 'log' ? 'log' : Math.min(cooking.step, recipe.content.steps.length)
  // Food may be in the oven: a timer still on says when it ends. Only cook mode can ring it.
  const timers = Object.entries(shownTimers(loadTimers(localStorage, userId, recipe.id), now))
  return (
    <section className="notice notice-info resume" aria-label={`The cook in progress: ${recipe.title}`}>
      <p>
        {step === 'log'
          ? `You finished ${recipe.title}. How did it go?`
          : step === 0
            ? `You were getting ready to cook ${recipe.title}.`
            : `You were cooking ${recipe.title}: step ${step} of ${recipe.content.steps.length}.`}
      </p>
      {step !== 'log' &&
        timers.map(([label, timer]) => (
          <p key={label}>
            {timer.endsAt <= now ? `${label}: time is up.` : `${label} timer: ends at ${timeOfDay(timer.endsAt)}.`}
          </p>
        ))}
      <div className="actions">
        <Link className="button" to={step === 'log' ? `/cook/${recipe.id}/log` : `/cook/${recipe.id}/${step}`}>
          {step === 'log' ? 'Log it' : step === 0 ? 'Back to it' : `Back to step ${step}`}
        </Link>
        <button
          className="link-button"
          type="button"
          onClick={() => {
            // As leaving cook mode does: a timer still counting may be food in the oven.
            const at = Date.now()
            const running = Object.values(loadTimers(localStorage, userId, recipe.id)).some(
              (timer) => !timer.stopped && timer.endsAt > at,
            )
            if (running && !window.confirm('A timer is still running. Stop it?')) return
            // The card goes with its buttons: focus moves to what the menu suggests.
            focusNext('tray-title')
            clearCooking(localStorage, userId, recipe.id)
            clearTimers(localStorage, userId, recipe.id)
            onLetGo()
          }}
        >
          {step === 'log' ? 'Not logging it' : 'Not cooking it now'}
        </button>
      </div>
    </section>
  )
}

/** Away this many days without a cook, and the menu says welcome back. */
export const WELCOME_BACK_DAYS = 21

/** Whole weeks since the last cook, once they are three or more; null for a cook who never left, or never cooked. */
function weeksAway(logs: readonly CookLog[], today: string): number | null {
  const last = logs.reduce<string | null>((latest, log) => (latest === null || log.cookedOn > latest ? log.cookedOn : latest), null)
  if (last === null) return null
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${last}T00:00:00Z`)) / 86_400_000)
  return days < WELCOME_BACK_DAYS ? null : Math.floor(days / 7)
}

/** A way back in: a recipe already cooked well, one that needs no shop first, then the quickest. Null with none cooked well. */
function easyToRestart(logs: readonly CookLog[], shop: Shop, today: string): Recipe | null {
  const known = RECIPES.filter((recipe) => recipeState(recipe, logs) !== 'locked' && goodCooks(recipe, logs) > 0)
  return (
    known.toSorted(
      (a, b) =>
        Number(readyTonight(b, shop, today)) - Number(readyTonight(a, shop, today)) ||
        a.content.totalMinutes - b.content.totalMinutes,
    )[0] ?? null
  )
}

/**
 * Back after three weeks or more without a cook: what is still the cook's.
 * The streak may be gone; what was learned is not. The card under it offers
 * the way back in. Until the next cook.
 */
function WelcomeBack({ logs, weeks }: { logs: readonly CookLog[]; weeks: number }) {
  const skills = learnedTechniques(logs).size
  const mastered = RECIPES.filter((recipe) => recipeState(recipe, logs) === 'mastered').length
  const kept = [plural(skills, 'skill', 'skills'), ...(mastered === 0 ? [] : [`${mastered} mastered ${mastered === 1 ? 'recipe' : 'recipes'}`])]
  return (
    <section className="notice notice-info welcome-back" aria-label="Welcome back">
      <p>
        Welcome back. It has been {plural(weeks, 'week', 'weeks')} since your last cook.
        {skills > 0 && ` Your ${listOf(kept)} ${skills === 1 && mastered === 0 ? 'is' : 'are'} still yours.`}
      </p>
    </section>
  )
}

/** How many other recipes the Tonight line offers. */
const TONIGHT = 3

/**
 * Other recipes that need no shop tonight: groceries bought and fresh (not
 * past their days, frozen, thawing, or old enough to ask about), or
 * everything in the pantry. Quickest first, with when each would be ready.
 */
function Tonight({
  except,
  logs,
  shop,
  now,
  today,
}: {
  except: Recipe
  logs: readonly CookLog[]
  shop: Shop
  now: number
  today: string
}) {
  const ready = RECIPES.filter(
    (recipe) =>
      recipe.id !== except.id &&
      recipeState(recipe, logs) !== 'locked' &&
      readyTonight(recipe, shop, today) &&
      // Dinner was this an hour ago: not tonight again.
      !logs.some((log) => log.recipeId === recipe.id && log.cookedOn === today),
  )
    .toSorted((a, b) => a.content.totalMinutes - b.content.totalMinutes)
    .slice(0, TONIGHT)
  if (ready.length === 0) return null
  return (
    <section className="tonight" aria-labelledby="tonight-title">
      <h2 className="tonight-title" id="tonight-title">
        Also ready tonight, with what you have
      </h2>
      <ul className="rows">
        {ready.map((recipe) => (
          <li key={recipe.id}>
            <Link className="row" to={`/recipe/${recipe.id}`}>
              <span>
                <span className="row-title">{recipe.title}</span>
                <span className="row-note">
                  {formatMinutes(recipe.content.totalMinutes)}: eat around {readyAt(now, recipe.content.totalMinutes)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * What is left from a recent cook (lib/leftovers.ts): from when, the last
 * day to eat it, how to reheat it, and what leftover rice can become.
 */
function Leftovers({ userId, logs, today }: { userId: string; logs: readonly CookLog[]; today: string }) {
  const [eaten, setEaten] = useState(() => loadEaten(localStorage, userId))
  const title = useFocusTarget<HTMLHeadingElement>('leftovers-title')
  const left = leftoversOf(logs, today, eaten)
  // Every cook still within its days, eaten or not: the marks the phone keeps.
  if (left.length === 0) return null
  const friedRiceOpen = recipeState(FRIED_RICE, logs) !== 'locked'
  return (
    <section className="tonight" aria-labelledby="leftovers-title">
      <h2 className="tonight-title" id="leftovers-title" ref={title} tabIndex={-1}>
        Leftovers
      </h2>
      <ul className="rows">
        {left.map(({ cook, recipe, reheat, eatBy }) => (
          <li key={cook.id} className="leftover">
            <div className="plan-row">
              <span>
                <Link className="row-title" to={`/recipe/${recipe.id}`}>
                  {recipe.title}
                </Link>
                <span className="row-note">
                  From {dayName(cook.cookedOn, today)}. {eatBy === today ? 'Eat it today.' : `Eat by ${dayName(eatBy, today)}.`}
                </span>
              </span>
              <button
                className="link-button"
                type="button"
                aria-label={`All eaten: ${recipe.title}`}
                onClick={() => {
                  // The last one takes the section with it: focus moves to what the menu suggests.
                  focusNext(left.length === 1 ? 'tray-title' : 'leftovers-title')
                  setEaten(markEaten(localStorage, userId, cook.id, logs, today))
                }}
              >
                All eaten
              </button>
            </div>
            <p className="row-note">{reheat}</p>
            {makesRice(recipe) && (
              <p className="row-note">
                Leftover rice: reheat it only once, until it is steaming hot
                {friedRiceOpen ? (
                  <>
                    , or <Link to={`/cook/${FRIED_RICE.id}/3`}>make egg fried rice with it, from step 3</Link>.
                  </>
                ) : (
                  `, within the same ${LEFTOVER_DAYS} days.`
                )}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

function UpNext({
  recipe,
  restart,
  plan,
  logs,
  shop,
  now,
  onShopChange,
}: {
  recipe: Recipe
  /** The way back in after weeks away: a dish the cook already makes well. */
  restart: boolean
  /** Whether the suggestion is on this week's plan, and its groceries bought. */
  plan: 'bought' | 'planned' | null
  logs: readonly CookLog[]
  shop: Shop
  now: number
  onShopChange: ShopChange
}) {
  const add = useWrite()
  const again = useWrite()
  const frozen = useWrite()
  const thawed = useWrite()
  const still = useWrite()
  const heading = useFocusTarget<HTMLHeadingElement>('tray-title')
  const { content } = recipe
  const today = localDateString(new Date(now))
  // How its groceries stand, when bought (lib/freshness.ts): past their day or old enough to ask
  // about, the card settles that first; frozen or thawing, the meat thaws first.
  const groceries = plan === 'bought' ? groceryState(recipe, shop, today) : null
  const boughtOn = shop.shoppedOn.get(recipe.id)
  const by = boughtOn === undefined ? null : cookBy(recipe, boughtOn)
  const settleFirst = groceries === 'past' || groceries === 'old'
  const thawFirst = groceries === 'frozen' || groceries === 'thawing'
  const state = recipeState(recipe, logs)
  const last = lastCooked(recipe, logs)
  // Bought and fresh, or all in the pantry: nothing to plan or buy, so cooking leads.
  const cookNow = readyTonight(recipe, shop, today)
  const label =
    settleFirst && boughtOn !== undefined
      ? `Bought ${dayName(boughtOn, today)}`
      : groceries === 'frozen'
        ? 'In the freezer'
        : groceries === 'thawing'
          ? 'Thawing in the fridge'
          : plan === 'bought'
          ? 'Groceries bought'
          : plan === 'planned'
            ? 'On this week’s plan'
            : restart
              ? 'An easy one to start again'
              : state === 'ready'
                ? 'Cook this next'
                : 'Cook this again'
  // The first move is the one the week needs: plan it, then shop for it, then cook it.
  const start = (
    <Link className={cookNow ? 'button' : 'button button-quiet'} to={`/cook/${recipe.id}/0`}>
      Start cooking
    </Link>
  )
  const putBack = (quiet: boolean) => (
    <button
      className={quiet ? 'button button-quiet' : 'button'}
      type="button"
      aria-disabled={again.busy}
      onClick={() => void again.run(() => focusAfter('tray-title', () => shopForAgain(recipe.id, onShopChange)))}
    >
      Put it back on the list
    </button>
  )
  const froze = (quiet: boolean) => (
    <button
      className={quiet ? 'button button-quiet' : 'button'}
      type="button"
      aria-disabled={frozen.busy}
      onClick={() => void frozen.run(() => focusAfter('tray-title', () => markFrozen(recipe.id, onShopChange)))}
    >
      I froze it
    </button>
  )
  return (
    <section className="tray">
      <div className="tray-head">
        <p className="tray-label" aria-hidden="true">
          {label}
        </p>
        {/* The heading's name carries the label, so a list of headings still says what this dish is for. */}
        <h2 className="tray-title" aria-label={`${label}: ${recipe.title}`} ref={heading} tabIndex={-1}>
          {recipe.title}
        </h2>
      </div>
      <RecipePlate recipe={recipe} logs={logs} size={64} />
      <div className="tray-rest">
        <p className="tray-body">
          {groceries === 'past' && 'Unless you froze it, the meat is past its days: throw it out and put it back on the list.'}
          {groceries === 'old' && 'More than a week ago. Still have everything it needs?'}
          {groceries === 'frozen' && 'The night before you cook it, move the meat to the fridge to thaw. '}
          {groceries === 'thawing' &&
            boughtOn !== undefined &&
            `Ready to cook ${dayName(boughtOn, today)}${by === null ? '' : `, and by ${dayName(by, today)}`}. `}
          {!settleFirst && (
            <>
              {thawFirst
                ? `${formatMinutes(content.totalMinutes)} once the meat has thawed.`
                : `${formatMinutes(content.totalMinutes)}: start now and eat around ${readyAt(now, content.totalMinutes)}.`}{' '}
              {formatCents(cookCostPerServingCents(content, shop.prices))} a serving instead of{' '}
              {formatCents(orderCostPerServingCents(recipe, shop.prices))} delivered.
              {groceries === 'fresh' &&
                by !== null &&
                ` ${by === today ? 'Cook it today' : `Cook it by ${dayName(by, today)}`}, while the meat is fresh.`}
            </>
          )}
          {/* Once it is all mastered, the suggestion is whatever has waited longest. */}
          {state === 'mastered' && last !== null && ` Mastered, and not cooked since ${formatCookedOn(last)}.`}
        </p>
        <div className="actions">
          {groceries === 'past' && putBack(false)}
          {groceries === 'past' && froze(true)}
          {groceries === 'frozen' && (
            <button
              className="button"
              type="button"
              aria-disabled={thawed.busy}
              onClick={() =>
                void thawed.run(() => focusAfter('tray-title', () => moveToFridge(recipe.id, today, onShopChange)))
              }
            >
              Moved it to the fridge
            </button>
          )}
          {groceries === 'old' && (
            <button
              className="button"
              type="button"
              aria-disabled={still.busy}
              onClick={() => void still.run(() => focusAfter('tray-title', () => stillHave(recipe.id, today, onShopChange)))}
            >
              Still have them
            </button>
          )}
          {groceries === 'old' && putBack(true)}
          <Saving busy={again.busy || frozen.busy || thawed.busy || still.busy} />
          {cookNow && start}
          {/* Frozen as Done shopping advised, before its day: said here, so the card stops saying to cook it. */}
          {groceries === 'fresh' && by !== null && froze(true)}
          {plan === null && !cookNow && (
            <button
              className="button"
              type="button"
              aria-disabled={add.busy}
              onClick={() => void add.run(() => focusAfter('tray-shop', () => planRecipe(recipe.id, onShopChange)))}
            >
              Add to this week
            </button>
          )}
          <Saving busy={add.busy} />
          {plan === 'planned' && !cookNow && <ShopForIt />}
          {/* Meat past its day, groceries in doubt and frozen meat are settled first: no way to start cooking until then. */}
          {!cookNow && !settleFirst && !thawFirst && start}
          <Link className="button button-quiet" to={`/recipe/${recipe.id}`}>
            Read the recipe
          </Link>
        </div>
        <ErrorNotice error={add.error} />
        <ErrorNotice error={again.error} />
        <ErrorNotice error={frozen.error} />
        <ErrorNotice error={thawed.error} />
        <ErrorNotice error={still.error} />
      </div>
    </section>
  )
}

/** The way from a planned suggestion to its groceries. Takes focus when "Add to this week" puts it there. */
function ShopForIt() {
  const ref = useFocusTarget<HTMLAnchorElement>('tray-shop')
  return (
    <Link className="button" to="/shop" ref={ref}>
      Shop for it
    </Link>
  )
}

function RecipeRow({ recipe, logs }: { recipe: Recipe; logs: readonly CookLog[] }) {
  const state = recipeState(recipe, logs)
  return (
    <li>
      <Link className={`row row-${state}`} to={`/recipe/${recipe.id}`}>
        <RecipePlate recipe={recipe} logs={logs} size={44} />
        <span>
          <span className="row-title">{recipe.title}</span>
          <span className="row-note">{rowNote(recipe, logs)}</span>
        </span>
      </Link>
    </li>
  )
}

