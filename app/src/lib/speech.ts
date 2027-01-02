// Cook mode, read aloud (Rowan's call, October 31, 2026): with hands in the
// food and the phone across the counter, the cook hears each new step on Next
// step, and what a timer says when it rings or asks for a stir, in the words
// the screen shows. Through the browser's own voice (speechSynthesis), so
// nothing new is downloaded and nothing is sent anywhere.
//
// Off unless the cook turns it on, per phone and per account: a cook using a
// screen reader already hears the step and the timer's words (cook mode's
// live regions), and would hear everything twice.
//
// A phone speaks only after a tap on the page has spoken once (iOS), like the
// timer's ring: the tap that turns reading on says so aloud, and the taps that
// turn the ring's sound on (Start timer, the first tap after a reload) wake
// the voice too (components/useCookTimers.ts).

import { readKept } from './kept'

const key = (owner: string) => `first-course:read-aloud:${owner}`

/** Whether this cook asked this phone to read cook mode aloud. */
export function readAloudOn(storage: Storage, owner: string): boolean {
  return (
    readKept(storage, key(owner), (stored) => {
      if (stored !== 'on') throw new Error(`The read-aloud setting saved on this phone is not on or off: ${stored}`)
      return true
    }) ?? false
  )
}

export function setReadAloud(storage: Storage, owner: string, on: boolean) {
  if (on) storage.setItem(key(owner), 'on')
  else storage.removeItem(key(owner))
}

/** What is said aloud as the new step comes up: "Step 3 of 8. Heat the skillet…". */
export function stepSpeech(step: number, last: number, text: string): string {
  return `Step ${step} of ${last}. ${text}`
}

const FRACTIONS = { '¼': 'a quarter', '½': 'a half', '¾': 'three quarters' } as const
const ADJECTIVES = { '¼': 'quarter', '½': 'half', '¾': 'three-quarter' } as const
type Fraction = keyof typeof FRACTIONS

/**
 * A recipe's words as a voice should say them. A voice reads "1½" as "one
 * one-half" and "425°F" as "425 degrees F", so the amounts are said the way a
 * cook says them: "1 and a half teaspoons", "half-inch coins", "425 degrees
 * Fahrenheit".
 */
export function spoken(text: string): string {
  return (
    text
      // "1½ teaspoons": the whole and the part.
      .replace(/(\d)([¼½¾])/g, (_, whole: string, part: Fraction) => `${whole} and ${FRACTIONS[part]}`)
      // "½-inch coins": a size.
      .replace(/([¼½¾])-/g, (_, part: Fraction) => `${ADJECTIVES[part]}-`)
      // "½ teaspoon of the salt".
      .replace(/[¼½¾]/g, (part) => FRACTIONS[part as Fraction])
      .replace(/(\d)\s?°F/g, '$1 degrees Fahrenheit')
  )
}

/** Whether this browser has a voice to read with. Every phone the app is for does; some desktop browsers do not. */
export function canSpeak(): boolean {
  return 'speechSynthesis' in window
}

// Whether a tap has spoken on this page load, which lets a phone speak later without one.
let woken = false
// What is waiting to be said after the ring's beeps.
let waiting: number | undefined

function utter(text: string) {
  const utterance = new SpeechSynthesisUtterance(spoken(text))
  utterance.lang = 'en-US'
  window.speechSynthesis.speak(utterance)
}

/** Says this now, over anything still being said. Called from a tap, it also wakes the voice. */
export function say(text: string) {
  stopSpeaking()
  woken = true
  utter(text)
}

/** Says this once `delayMs` has passed: after a ring's beeps, so the words are not lost under them. */
export function sayAfter(text: string, delayMs: number) {
  stopSpeaking()
  waiting = window.setTimeout(() => {
    waiting = undefined
    utter(text)
  }, delayMs)
}

/** Stops whatever is being said, and anything waiting to be. */
export function stopSpeaking() {
  window.clearTimeout(waiting)
  waiting = undefined
  window.speechSynthesis.cancel()
}

/**
 * On a tap, with reading on: an empty utterance, once per page load, so the
 * phone lets later words be said without a tap (a ring, a stir). Nothing is heard.
 */
export function wakeSpeech() {
  if (woken) return
  woken = true
  window.speechSynthesis.speak(new SpeechSynthesisUtterance(''))
}
