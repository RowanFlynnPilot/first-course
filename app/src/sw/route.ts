// Which way the service worker (worker.ts) answers a request. Kept apart from
// the worker, with no browser types, so the rule is tested on its own
// (route.test.ts) and the worker only carries it out.
//
// The worker exists so the installed app opens in a store with no signal, and
// it must never run an old deploy while the phone is online (CLAUDE.md, "Opens
// with no signal"). So:
//
// - Anything not a GET on the app's own site under its path is left to the
//   network, untouched: Supabase above all. The cook's data never comes from
//   this cache; the kitchen snapshot (lib/snapshot.ts) is what the app keeps.
// - The page itself is asked of the network first, every time, with whatever
//   hashed files it names that are not kept yet (a newer deploy's), and all of
//   it has PAGE_WAIT_MS to arrive. A page alone would open on nothing when its
//   scripts stall on one bar of signal, with a working app on the phone. In
//   time, the open runs the newest deploy; if not, the kept page answers.
// - The deploy's own files (hashed scripts and styles, the fonts, the icons,
//   the manifest) come from the cache when it has them: a hashed name is its
//   content, and the rest are hashed into the cache's name (vite.config.ts),
//   so a deploy that changes one installs a new worker with a new cache.
//   A hashed file the cache does not have goes to the network.

/** How long a page, and the new files it names, may take before the kept page answers: a store with one bar. */
export const PAGE_WAIT_MS = 4000

/** Every cache this app makes is named with this, then the deploy's hash. Other sites share the origin, and their caches. */
export const CACHE_PREFIX = 'first-course-'

export type Route = 'page' | 'shell' | 'network'

export interface Asked {
  readonly url: string
  readonly method: string
  /** The request's mode: 'navigate' for the page itself. */
  readonly mode: string
}

/**
 * How to answer a request. `scope` is the worker's scope, the app's address
 * ("https://rowanflynnpilot.github.io/first-course/"), and `shell` the full
 * addresses of the deploy's files the worker keeps.
 */
export function routeOf(request: Asked, scope: string, shell: ReadonlySet<string>): Route {
  if (request.method !== 'GET') return 'network'
  const url = new URL(request.url)
  const home = new URL(scope)
  // The origin is shared with other sites under other paths: only this app's path is the app's.
  if (url.origin !== home.origin || !url.pathname.startsWith(home.pathname)) return 'network'
  if (request.mode === 'navigate') return 'page'
  return shell.has(url.origin + url.pathname) || isHashed(url.href, scope) ? 'shell' : 'network'
}

/** Whether a file's name is its content (Vite's hashed scripts and styles), so a copy of it is never old. */
export function isHashed(address: string, scope: string): boolean {
  return address.startsWith(new URL('assets/', scope).href)
}

/** The full addresses of the hashed files a page names: its script, what that script imports, and its styles. */
export function filesNamed(html: string, scope: string): string[] {
  const named = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((match) => new URL(match[1] ?? '', scope).href)
  return [...new Set(named.filter((address) => isHashed(address, scope)))]
}

/**
 * The caches a new deploy's worker deletes once it takes over: this app's
 * older ones, never another site's. rowanflynnpilot.github.io is one origin
 * for some forty sites, and the cache storage is the origin's.
 */
export function oldCaches(names: readonly string[], current: string): string[] {
  return names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== current)
}

/** The full addresses of the files a deploy keeps, from their paths under the scope ('' is the page). */
export function shellAddresses(scope: string, files: readonly string[]): string[] {
  return files.map((file) => {
    if (file.startsWith('/') || file.includes('..') || file.includes('?') || file.includes('#')) {
      throw new Error(`The app shell lists a file outside the app: ${file}`)
    }
    return new URL(file, scope).href
  })
}
