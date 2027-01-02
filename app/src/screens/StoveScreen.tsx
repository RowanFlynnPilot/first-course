// "Know your stove": a drill with water and two pans, for before the first
// cook and for any new stove after it. A page to read at the stove, not cook
// mode: nothing is timed, logged or stored.

import { EquipmentList } from '../components/EquipmentList'
import { MenuLink } from '../components/MenuLink'
import { usePageTitle } from '../components/usePageTitle'
import { STOVE_EQUIPMENT, STOVE_MINUTES, STOVE_SETTINGS, STOVE_STEPS } from '../curriculum/stove'
import { useKitchen } from '../kitchen'
import { plural } from '../lib/format'

export function StoveScreen() {
  const { shop } = useKitchen()
  usePageTitle('Know your stove')
  return (
    <main className="page">
      <MenuLink />
      <h1 className="title">Know your stove</h1>
      <p className="lede">
        Every recipe here names a heat, and every stove has its own idea of what that means. This finds yours: about{' '}
        {STOVE_MINUTES} minutes, two pans, water, and no food.
      </p>

      <section className="section">
        <h2 className="section-title">What you need</h2>
        <EquipmentList items={STOVE_EQUIPMENT} kit={shop.kit} />
      </section>

      <section className="section">
        <h2 className="section-title">The drill</h2>
        <p className="section-note">{plural(STOVE_STEPS.length, 'step', 'steps')}. Read them all once before you turn anything on.</p>
        <ol className="method">
          {STOVE_STEPS.map((step) => (
            <li key={step.text}>
              {step.text}
              {step.why !== null && (
                <p className="why">
                  <strong>Why.</strong> {step.why}
                </p>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section className="section">
        <h2 className="section-title">What the dial means here</h2>
        <p className="section-note">What each heat looks like, and what the recipes use it for.</p>
        <dl className="settings">
          {STOVE_SETTINGS.map((setting) => (
            <div key={setting.name}>
              <dt>{setting.name}</dt>
              <dd>
                {setting.looks} <span className="row-note">{setting.uses}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  )
}
