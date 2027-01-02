// The service worker: the app shell kept on the phone, so the installed app
// opens with no signal. Built into sw.js by the app-shell plugin in
// vite.config.ts, which puts SHELL in front of it: this deploy's cache name
// and the files it keeps. How each request is answered, and why an online
// open never runs an old deploy, is in route.ts.

import { filesNamed, isHashed, oldCaches, PAGE_WAIT_MS, routeOf, shellAddresses } from './route'

declare const self: ServiceWorkerGlobalScope
/** Written in by vite.config.ts: the cache for this deploy, and its files as paths under the scope ('' is the page). */
declare const SHELL: { readonly cache: string; readonly files: readonly string[] }

const scope = self.registration.scope
const files = shellAddresses(scope, SHELL.files)
const shell = new Set(files)

/**
 * Keeps the whole deploy, or nothing. Each file is checked with the server
 * first (GitHub Pages lets the browser keep one 10 minutes unasked), and
 * downloaded again only if it changed: the page preloaded the fonts seconds
 * ago, and they are a third of a first open. A hashed file, whose name is its
 * content, is not even asked about: the page may just have loaded it, and on
 * weak signal a second copy would compete with the open.
 */
async function keepShell(): Promise<void> {
  const cache = await caches.open(SHELL.cache)
  await cache.addAll(files.map((file) => new Request(file, { cache: isHashed(file, scope) ? 'default' : 'no-cache' })))
}

self.addEventListener('install', (event) => {
  // One file that fails fails the install, and the worker before stays.
  event.waitUntil(keepShell().then(() => self.skipWaiting()))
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
  event.respondWith(route === 'page' ? page(event) : kept(event.request))
})

/**
 * The newest deploy whenever it arrives in time, whole; else the page this
 * worker's deploy kept (route.ts). Another site on the origin can clear every
 * cache here, this app's too: with nothing kept, the network is all there is,
 * however slow, and the shell is kept again for the next open.
 */
async function page(event: FetchEvent): Promise<Response> {
  const saved = await caches.open(SHELL.cache).then((cache) => cache.match(scope, { ignoreVary: true }))
  if (saved === undefined) {
    event.waitUntil(keepShell())
    return fetch(event.request)
  }
  try {
    return await newest(event.request)
  } catch {
    // No signal, too slow, or the host is down.
    return saved
  }
}

/** The page from the server, checked with it, and every hashed file it names, all within PAGE_WAIT_MS. */
async function newest(request: Request): Promise<Response> {
  const signal = AbortSignal.timeout(PAGE_WAIT_MS)
  const answer = await fetch(request, { cache: 'no-cache', signal })
  // The host is failing for now. A page that is gone (404) is shown as gone.
  if (answer.status >= 500) throw new Error(`The site answered ${answer.status}`)
  const html = await answer.text()
  const cache = await caches.open(SHELL.cache)
  const named = filesNamed(html, scope)
  const have = await Promise.all(named.map((file) => cache.match(file, { ignoreVary: true })))
  await cache.addAll(named.filter((_, index) => have[index] === undefined).map((file) => new Request(file, { signal })))
  return new Response(html, { status: answer.status, statusText: answer.statusText, headers: answer.headers })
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
