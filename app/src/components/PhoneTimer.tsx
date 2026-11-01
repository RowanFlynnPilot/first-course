// Under a long running timer: the page rings only while it is on screen. On
// an iPhone or iPad a link starts the Clock app's own timer too, through a
// Shortcut the cook builds once (lib/apple.ts), with the steps right here.

import { appleDevice, SHORTCUT_NAME, shortcutUrl, type AppleDevice } from '../lib/apple'

export function PhoneTimer({ seconds }: { seconds: number }) {
  const device = appleDevice(navigator.userAgent, navigator.maxTouchPoints)
  return (
    <div className="timer-away">
      <p className="row-note">
        This page can ring only while it is on screen. Putting the phone down or switching apps? Set your phone’s own
        timer to match.
      </p>
      {device !== null && (
        <>
          <a className="link-button" href={shortcutUrl(seconds)}>
            Also start the {device}’s timer
          </a>
          <ShortcutSetup device={device} />
        </>
      )}
    </div>
  )
}

/** Building the Shortcut, once, for a cook who has never opened the Shortcuts app. */
function ShortcutSetup({ device }: { device: AppleDevice }) {
  return (
    <details className="shortcut-setup">
      <summary>Set it up once</summary>
      <p>
        The link runs a shortcut that starts the {device}’s Clock timer, which rings even with the screen locked. Make the
        shortcut once, in Apple’s Shortcuts app:
      </p>
      <ol className="method">
        <li>Open the Shortcuts app. It comes with the {device}; if it is missing, get it free from the App Store.</li>
        <li>Tap + at the top right. A new, empty shortcut opens.</li>
        <li>
          Tap its name at the top (“New Shortcut”), then tap Rename. Type <strong>{SHORTCUT_NAME}</strong>, exactly as
          written here, and tap Done on the keyboard.
        </li>
        <li>Tap Add Action, type Start Timer in the search field, and tap Start Timer, the one with the Clock icon.</li>
        <li>
          The action reads “Start timer for 30 minutes”. Tap 30. In the row of choices above the keyboard, tap Shortcut
          Input; swipe the row sideways if it is not in view.
        </li>
        <li>Tap minutes and choose seconds.</li>
        <li>Tap Done at the top right.</li>
      </ol>
      <p>
        To check it, start a timer here and tap “Also start the {device}’s timer”. The {device} asks whether to open
        Shortcuts: tap Open. The Clock’s timer should match this one; if it is far off, check that the action says
        seconds. To come back, tap the small arrow at the top left of the screen.
      </p>
    </details>
  )
}
