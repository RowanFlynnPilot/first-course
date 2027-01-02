// A newer deploy, found while the app is open. An installed app is closed
// rarely, so the page can run last week's code for days, and old code cannot
// read what a newer deploy added (a recipe id in another device's cook).
// Coming back after a while, the app asks the browser to check sw.js
// (lookForDeploy); a new worker keeps its own deploy's files, drops the old
// ones and takes over this page, and if the files this page was built from
// are no longer among the kept ones, the page is stale. App.tsx reloads a
// stale page only on the menu, at a moment nothing is lost (Rowan's call,
// January 2, 2027; docs/decisions.md).
//
// A worker also takes over a page that was opened online just after a deploy,
// which already runs the new code: its files are the kept ones, so it is not
// stale and nothing reloads.

/**
 * What the worker names its caches with (CACHE_PREFIX in sw/route.ts), said again here: a module the page
 * and the worker both import becomes a chunk of its own, and a service worker must be one file. A test
 * holds the two together.
 */
export const SHELL_PREFIX = 'first-course-'

let stale = false
const listeners = new Set<() => void>()

/** Whether a newer deploy has replaced the one this page was built from. */
export function staleDeploy(): boolean {
  return stale
}

/** Calls back when the page becomes stale; returns how to stop. For useSyncExternalStore. */
export function onStaleDeploy(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Whether the shell the phone keeps is another deploy's: one of this page's own files is not in it. */
export function shellMovedOn(pageFiles: readonly string[], kept: ReadonlySet<string>): boolean {
  return pageFiles.some((file) => !kept.has(file))
}

/** The hashed files this page was built from, as the page names them: its scripts and its style sheets. */
function pageFiles(): string[] {
  const named = document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>(
    'script[src], link[rel="stylesheet"][href], link[rel="modulepreload"][href]',
  )
  return [...named].map((element) => (element instanceof HTMLScriptElement ? element.src : element.href))
}

/**
 * The addresses in the one shell kept, or null when there is not exactly one:
 * none (another site on the origin cleared it) or two (a worker mid-change)
 * say nothing about this page.
 */
async function keptFiles(): Promise<ReadonlySet<string> | null> {
  const shells = (await caches.keys()).filter((name) => name.startsWith(SHELL_PREFIX))
  const [only] = shells
  if (only === undefined || shells.length > 1) return null
  const requests = await caches.open(only).then((cache) => cache.keys())
  return new Set(requests.map((request) => request.url))
}

async function check(): Promise<void> {
  const kept = await keptFiles()
  if (kept === null || !shellMovedOn(pageFiles(), kept)) return
  stale = true
  for (const listener of listeners) listener()
}

/** Once, as the worker is registered (main.tsx): a worker that takes over the page may be a newer deploy's. */
export function watchDeploys(): void {
  navigator.serviceWorker.addEventListener('controllerchange', () => void check())
}

/**
 * Asks the browser to check sw.js with the server now. Where there is no
 * worker (development, plain HTTP) there is nothing to ask. A check that
 * fails is one made with no signal: the next one asks again.
 */
export function lookForDeploy(): void {
  if (!('serviceWorker' in navigator)) return
  void navigator.serviceWorker
    .getRegistration(import.meta.env.BASE_URL)
    .then((registration) => registration?.update())
    .catch(() => undefined)
}

/** When this page's deploy was committed, from the page itself (vite.config.ts writes it in). */
export function deployedAt(): Date {
  const stamp = document.querySelector<HTMLMetaElement>('meta[name="deployed"]')?.content
  const at = stamp === undefined ? Number.NaN : Date.parse(stamp)
  if (Number.isNaN(at)) throw new Error('The page does not say when it was deployed')
  return new Date(at)
}
