// What this phone keeps for a cook (the cart, the cooks in progress, timers,
// leftovers marked eaten, the read-aloud setting) is read through here.

/**
 * Reads one thing kept on this phone, or null when there is none. A copy that
 * cannot be read is forgotten as it throws: the cook sees what was wrong once,
 * and the next open starts clean, where it would otherwise fail the same way
 * on every open (the kitchen snapshot does the same, lib/snapshot.ts).
 */
export function readKept<T>(storage: Storage, key: string, read: (stored: string) => T): T | null {
  const stored = storage.getItem(key)
  if (stored === null) return null
  try {
    return read(stored)
  } catch (cause) {
    storage.removeItem(key)
    throw cause
  }
}
