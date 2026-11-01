// The iPhone's own timer, for a locked phone. No web page can ring from a
// locked screen, but on an iPhone or iPad a link can run a Shortcut that
// starts the Clock app's timer, which can. The cook builds the Shortcut once,
// by the steps cook mode gives, under this exact name.

/** The Shortcut's name, exactly as the cook types it in the Shortcuts app. */
export const SHORTCUT_NAME = 'First Course timer'

export type AppleDevice = 'iPhone' | 'iPad'

/**
 * Which Apple touch device this browser is on, or null elsewhere. iPadOS
 * Safari says it is a Mac by default; a Mac with a touch screen does not
 * exist, so a "Macintosh" that takes touches is an iPad.
 */
export function appleDevice(userAgent: string, maxTouchPoints: number): AppleDevice | null {
  if (/\b(iPhone|iPod)\b/.test(userAgent)) return 'iPhone'
  if (/\biPad\b/.test(userAgent)) return 'iPad'
  if (/\bMacintosh\b/.test(userAgent) && maxTouchPoints > 0) return 'iPad'
  return null
}

/** Runs the Shortcut with the seconds left as its input (Apple's run-shortcut URL scheme, text input). */
export function shortcutUrl(seconds: number): string {
  if (!Number.isInteger(seconds) || seconds <= 0) throw new Error(`A timer for ${seconds} seconds cannot be started`)
  return `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT_NAME)}&input=text&text=${seconds}`
}
