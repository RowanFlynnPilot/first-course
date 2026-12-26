// The menu so far: every recipe as a small plate, a row per course, so the
// whole skill tree shows at a glance. Each
// plate is a link to its recipe. All of it is read off the cook log.

import { Link } from 'react-router'
import type { Tier } from '../curriculum/types'
import { COURSE_NAMES } from '../lib/format'
import { courseProgress, usualCooked, type CookLog } from '../lib/progress'
import { RecipePlate } from './Plate'

/** The courses in menu order, the usual last: the shelf keeps one order, wherever the menu puts the usual. */
const ROWS: readonly Tier[] = [1, 2, 3, 4, 5]

/** Small enough for a course to fit a row, even enough for a dish to sit crisp on it. */
const PLATE_SIZE = 34

export function Shelf({ logs }: { logs: readonly CookLog[] }) {
  return (
    <section className="shelf" aria-labelledby="shelf-title">
      <h2 className="shelf-title" id="shelf-title">
        The menu so far
      </h2>
      <p className="section-note">
        Each plate is a recipe. Its yolk grows with every good cook. A dashed plate is still locked.
      </p>
      {ROWS.map((tier) => {
        const course = courseProgress(tier, logs)
        const count =
          tier === 5
            ? `${usualCooked(logs)} of ${course.recipes.length} cooked`
            : `${course.learned.length} of ${course.skills.length} skills`
        return (
          <div className="shelf-row" key={tier}>
            <p className="shelf-label" id={`shelf-${tier}`}>
              <span className="shelf-course">{COURSE_NAMES[tier]}</span> <span className="row-note">{count}</span>
            </p>
            <ul className="shelf-plates" aria-labelledby={`shelf-${tier}`}>
              {course.recipes.map((recipe) => (
                <li key={recipe.id}>
                  <Link className="shelf-plate" to={`/recipe/${recipe.id}`}>
                    <RecipePlate recipe={recipe} logs={logs} size={PLATE_SIZE} named />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </section>
  )
}

/**
 * A course's skills under its heading on the menu: one pip each, yolk once
 * learned. The note beside it says the count in words, so a screen reader
 * skips the pips.
 */
export function SkillMeter({ tier, logs }: { tier: Tier; logs: readonly CookLog[] }) {
  const { skills, learned } = courseProgress(tier, logs)
  return (
    <span className="skill-meter" aria-hidden="true">
      {skills.map((skill) => (
        <span key={skill} className={learned.includes(skill) ? 'skill-pip skill-pip-on' : 'skill-pip'} />
      ))}
    </span>
  )
}
