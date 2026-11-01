// The service worker: the app shell kept on the phone, so the installed app
// opens with no signal. Built into sw.js by the app-shell plugin in
// vite.config.ts, which puts SHELL in front of it: this deploy's cache name
// and the files it keeps. How each request is answered, and why an online
// open never runs an old deploy, is in route.ts.

import { oldCaches, PAGE_WAIT_MS, routeOf, shellAddresses } from './route'

declare const self: ServiceWorkerGlobalScope
/** Written in by vite.config.ts: the cache for this deploy, and its files as paths under the scope ('' is the page). */
declare const SHELL: { readonly cache: string; readonly files: readonly string[] }

const scope = self.registration.scope
const files = shellAddresses(scope, SHELL.files)
const shell = new Set(files)

self.addEventListener('install', (event) => {
  // Every file from the server, past the browser's own cache (GitHub Pages lets it keep a file 10 minutes),
  // so the shell is this deploy's whole. One file that fails fails the install, and the worker before stays.
  event.waitUntil(
    caches
      .open(SHELL.cache)
      .then((cache) => cache.addAll(files.map((file) => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  // Only this app's older caches: the origin's other sites keep theirs.
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(oldCaches(names, SHELL.cache).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const route = routeOf(event.request, scope, shell)
  if (route === 'network') return
  event.respondWith(route === 'page' ? page(event.request) : kept(event.request))
})

/**
 * The page, from the server whenever it answers in time, checked with it
 * rather than taken from the browser's cache, so an online open runs the
 * newest deploy. With no answer, the page this worker's deploy kept.
 */
async function page(request: Request): Promise<Response> {
  try {
    return await fetch(request, { cache: 'no-cache', signal: AbortSignal.timeout(PAGE_WAIT_MS) })
  } catch (cause) {
    const saved = await caches.open(SHELL.cache).then((cache) => cache.match(scope, { ignoreVary: true }))
    if (saved === undefined) throw new Error(`No answer for the page, and none kept on this phone: ${String(cause)}`, { cause })
    return saved
  }
}

/**
 * A file of the deploy: its name is its content, so the kept one is the one.
 * The cache holds one answer per address, so the request's headers do not
 * choose among them: a server's "Vary: Origin" would otherwise miss every
 * script, which the page asks for with an Origin and the install did not.
 */
async function kept(request: Request): Promise<Response> {
  const saved = await caches.open(SHELL.cache).then((cache) => cache.match(request, { ignoreSearch: true, ignoreVary: true }))
  return saved ?? fetch(request)
}
