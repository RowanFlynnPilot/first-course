import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { NailedItCues, NOTES_LABEL, TroublePicker } from '../components/CookFeedback'
import { LockedPage } from '../components/LockedNotice'
import { RatingPicker } from '../components/RatingPicker'
import { usePageTitle } from '../components/usePageTitle'
import { useWrite } from '../components/useWrite'
import { ErrorNotice, Saving } from '../components/WriteStatus'
import { clearCooking, forgetCookId, keepCookId, loadCooking, unansweredCook } from '../lib/cooking'
import { insertCookLog, newCookId, NOTES_MAX } from '../lib/cookLogs'
import { checkCookedOn, EARLIEST_COOK, localDateString } from '../lib/format'
import { cookNotice, type CookNotice } from '../lib/notice'
import { cookable, keptTroubles, whatTheRatingDecides, type Rating } from '../lib/progress'
import { clearTimers, loadTimers, shownTimers } from '../lib/timers'
import type { Recipe } from '../curriculum/types'
import { useToday } from '../components/useNow'
import { useKitchen } from '../kitchen'

/** `onNotice` gets what the cook earned, for the menu to show once. */
type LogProps = { onNotice: (earned: CookNotice) => void }

export function LogScreen({ onNotice }: LogProps) {
  const { logs } = useKitchen()
  const { id } = useParams()
  if (id === undefined) throw new Error('Log route is missing its id')
  // Same gate as cook mode, checked before anything is written.
  const gate = cookable(id, logs)
  if (gate.content === null) return <LockedPage recipe={gate.recipe} logs={logs} />
  return <LogForm recipe={gate.recipe} onNotice={onNotice} />
}

function LogForm({ recipe, onNotice }: LogProps & { recipe: Recipe }) {
  const { userId, chef, logs, shop, onLogged } = useKitchen()
  const navigate = useNavigate()
  usePageTitle(`Log a cook: ${recipe.title}`)
  const [rating, setRating] = useState<Rating | null>(null)
  const [notes, setNotes] = useState('')
  const [troubles, setTroubles] = useState<readonly string[]>([])
  // Today where the cook is, kept current: the latest date the form takes.
  const today = useToday()
  // The day the cook finished it, when cook mode says so: dinner logged from the menu the next
  // morning is still last night's (decision 10). Otherwise today, unless the cook picks another day.
  const [cookedOn, setCookedOn] = useState(() => {
    const finished = loadCooking(localStorage, userId, recipe.id, Date.now())
    return finished !== null && finished.step === 'log'
      ? localDateString(new Date(finished.at))
      : today
  })
  // Finished in cook mode, not logged from the recipe page: the form keeps a way back to the last step.
  const [fromCookMode] = useState(() => loadCooking(localStorage, userId, recipe.id, Date.now())?.step === 'log')
  const lastStep = recipe.content.steps.length
  // One id for this cook, however many times Save is tapped, and however often the form is opened
  // again after a save whose answer never came.
  const [cookId] = useState(() => unansweredCook(localStorage, userId, recipe.id, logs) ?? newCookId())
  const { busy, error, run } = useWrite()
  // A date the form will not take is said beside the field, which it is tied to.
  const [dateError, setDateError] = useState<string | null>(null)

  function save(event: FormEvent) {
    event.preventDefault()
    // Save stays focusable before a rating is picked (a disabled button drops focus), so a tap moves to the choices.
    if (rating === null) {
      document.querySelector<HTMLInputElement>('input[name="rating"]')?.focus()
      return
    }
    try {
      checkCookedOn(cookedOn, today)
      setDateError(null)
    } catch (cause) {
      setDateError((cause as Error).message)
      document.querySelector<HTMLInputElement>('input[type="date"]')?.focus()
      return
    }
    // Logged from the recipe page in the middle of a cook: saving stops its timers, so ask first, as cook mode does.
    const now = Date.now()
    const running = Object.values(shownTimers(loadTimers(localStorage, userId, recipe.id), now)).some((timer) => timer.endsAt > now)
    if (running && !window.confirm('A timer is still running. Stop it and log the cook?')) return
    void run(async () => {
      keepCookId(localStorage, userId, recipe.id, cookId)
      const log = await insertCookLog({
        id: cookId,
        recipeId: recipe.id,
        cookedOn,
        rating,
        notes: notes.trim(),
        troubles: keptTroubles(recipe, rating, troubles),
      })
      forgetCookId(localStorage, userId, recipe.id)
      // The cook is over: its timers are done, and the menu stops asking how it went.
      clearTimers(localStorage, userId, recipe.id)
      clearCooking(localStorage, userId, recipe.id)
      // A save retried after a lost answer can find this cook already in the log, brought in by a catch-up.
      const before = logs.filter((other) => other.id !== log.id)
      onLogged(log)
      onNotice(cookNotice(recipe, before, log, chef.name, shop.prices))
      // Replace, so Back from the menu cannot land on this form and log twice.
      navigate('/', { replace: true })
    })
  }

  return (
    <main className="page">
      <nav className="back">
        <Link to={`/recipe/${recipe.id}`}>{recipe.title}</Link>
        {/* Finished in cook mode: the last step, which may say to turn something off, is one tap back. */}
        {fromCookMode && <Link to={`/cook/${recipe.id}/${lastStep}`}>Back to step {lastStep}</Link>}
      </nav>
      <h1 className="title">How did it go?</h1>
      <form className="form" onSubmit={save}>
        <p className="section-note" id="rating-decides">
          {whatTheRatingDecides(recipe, logs)}
        </p>
        <NailedItCues recipe={recipe} id="nailed-it" />
        <RatingPicker value={rating} onChange={setRating} describedBy="rating-decides nailed-it" />
        <TroublePicker recipe={recipe} rating={rating} value={troubles} onChange={setTroubles} />
        <label className="field">
          {NOTES_LABEL}
          <textarea
            maxLength={NOTES_MAX}
            rows={3}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </label>
        <label className="field">
          Cooked on
          <input
            type="date"
            required
            min={EARLIEST_COOK}
            max={today}
            value={cookedOn}
            aria-invalid={dateError !== null}
            aria-describedby={dateError === null ? undefined : 'date-error'}
            onChange={(event) => setCookedOn(event.target.value)}
          />
        </label>
        <ErrorNotice error={dateError} id="date-error" />
        <ErrorNotice error={error} />
        {rating === null && (
          <p className="section-note" id="save-hint">
            Pick how it went first.
          </p>
        )}
        <div className="actions">
          <button
            className="button"
            type="submit"
            aria-disabled={busy || rating === null}
            aria-describedby={rating === null ? 'save-hint' : 'rating-decides'}
          >
            Save this cook
          </button>
          <Saving busy={busy} />
        </div>
      </form>
    </main>
  )
}
