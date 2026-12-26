// Cook mode's running timer, drawn as a plate: a white face with the label
// above the clock and when it ends below, and a cobalt rim that runs down as
// the time goes, ketchup once the time is up. The rim moves smoothly from one
// second to the next, and steps under reduced motion (styles.css).

import { formatClock, timeOfDay } from '../lib/format'

/** A step longer than this gets the smaller plate, so its words and Next step still fit on a phone. */
export const LONG_STEP_CHARACTERS = 240

/** The rim's circle in the plate's 100-unit drawing. */
const RIM_RADIUS = 45
const RIM_LENGTH = 2 * Math.PI * RIM_RADIUS

export function TimerPlate({
  label,
  seconds,
  left,
  endsAt,
  small,
}: {
  label: string
  /** The timer's whole length. */
  seconds: number
  /** Seconds still to go: 0 once the time is up. */
  left: number
  /** When it ends, once the phone has it stored; null until then. */
  endsAt: number | null
  small: boolean
}) {
  const done = left === 0
  // The rim that is left: all of it at the start, none at the end. Once the time is up, the whole rim, in ketchup.
  const remaining = done ? 1 : Math.min(1, left / seconds)
  return (
    <div className={`timer-plate${small ? ' timer-plate-small' : ''}${done ? ' timer-plate-done' : ''}`}>
      <svg className="timer-ring" viewBox="0 0 100 100" aria-hidden="true">
        <circle className="timer-track" cx="50" cy="50" r={RIM_RADIUS} />
        <circle
          className="timer-left"
          cx="50"
          cy="50"
          r={RIM_RADIUS}
          strokeDasharray={`${RIM_LENGTH} ${RIM_LENGTH}`}
          style={{ strokeDashoffset: RIM_LENGTH * (1 - remaining) }}
        />
      </svg>
      <p className="timer-label">{label}</p>
      {/* An hour or more is two more figures: smaller, so the clock stays clear of the rim. */}
      <p className={`timer-clock${done ? ' timer-clock-done' : ''}${left >= 3600 ? ' timer-clock-hours' : ''}`}>{done ? 'Time is up' : formatClock(left)}</p>
      {!done && endsAt !== null && <p className="timer-ends">Ends {timeOfDay(endsAt)}</p>}
    </div>
  )
}
