// How the service worker answers each request (route.ts). The e2e suite
// checks the worker in a browser (offline.e2e.ts); this checks the rule on
// every kind of request, the new deploy included, which a browser test cannot
// stage without a second build.

import { describe, expect, it } from 'vitest'
import { filesNamed, oldCaches, routeOf, shellAddresses } from './route'

const SCOPE = 'https://rowanflynnpilot.github.io/first-course/'
const SHELL = new Set(shellAddresses(SCOPE, ['', 'assets/index-OLD.js', 'assets/index-OLD.css', 'fonts/atkinson.woff2', 'icon-192.png']))

const get = (url: string, mode = 'cors') => ({ url, method: 'GET', mode })

describe('the service worker’s routes', () => {
  it('never answers for Supabase, or for anything that is not a GET', () => {
    expect(routeOf(get('https://abc.supabase.co/rest/v1/cook_logs?select=id'), SCOPE, SHELL)).toBe('network')
    expect(routeOf(get('https://abc.supabase.co/auth/v1/token', 'navigate'), SCOPE, SHELL)).toBe('network')
    expect(routeOf({ url: `${SCOPE}assets/index-OLD.js`, method: 'POST', mode: 'cors' }, SCOPE, SHELL)).toBe('network')
    expect(routeOf({ url: SCOPE, method: 'HEAD', mode: 'navigate' }, SCOPE, SHELL)).toBe('network')
  })

  it('leaves alone the other sites that share the origin', () => {
    expect(routeOf(get('https://rowanflynnpilot.github.io/pinpoint-noir/', 'navigate'), SCOPE, SHELL)).toBe('network')
    expect(routeOf(get('https://rowanflynnpilot.github.io/first-course-old/assets/index-OLD.js'), SCOPE, SHELL)).toBe('network')
    expect(routeOf(get('https://rowanflynnpilot.github.io/'), SCOPE, SHELL)).toBe('network')
  })

  it('asks the network for the page first, whatever its address under the app', () => {
    expect(routeOf(get(SCOPE, 'navigate'), SCOPE, SHELL)).toBe('page')
    expect(routeOf(get(`${SCOPE}index.html`, 'navigate'), SCOPE, SHELL)).toBe('page')
    expect(routeOf(get(`${SCOPE}?from=home`, 'navigate'), SCOPE, SHELL)).toBe('page')
  })

  it('answers the deploy’s own files from the cache', () => {
    expect(routeOf(get(`${SCOPE}assets/index-OLD.js`), SCOPE, SHELL)).toBe('shell')
    expect(routeOf(get(`${SCOPE}fonts/atkinson.woff2`), SCOPE, SHELL)).toBe('shell')
    expect(routeOf(get(`${SCOPE}icon-192.png?v=2`), SCOPE, SHELL)).toBe('shell')
  })

  it('answers a newer deploy’s hashed files from the cache too, where the page that named them put them', () => {
    // The worker still running is the old one. A hashed name is its content, so a kept copy is never old,
    // and one that is not kept goes to the network (worker.ts).
    expect(routeOf(get(`${SCOPE}assets/index-NEW.js`), SCOPE, SHELL)).toBe('shell')
    expect(routeOf(get(`${SCOPE}assets/index-NEW.css`), SCOPE, SHELL)).toBe('shell')
    // A file whose name is not its content is only answered when this deploy kept it.
    expect(routeOf(get(`${SCOPE}icon-new.png`), SCOPE, SHELL)).toBe('network')
    // The worker's own script is never kept: the browser checks it with the server on every open.
    expect(routeOf(get(`${SCOPE}sw.js`), SCOPE, SHELL)).toBe('network')
  })

  it('finds the hashed files a page names, wherever the site is served from', () => {
    const html = `<link rel="icon" href="/first-course/icon.svg"><script type="module" crossorigin src="/first-course/assets/index-NEW.js"></script>
      <link rel="modulepreload" href="/first-course/assets/react-A.js"><link rel="stylesheet" href="./assets/index-NEW.css">
      <link rel="modulepreload" href="/first-course/assets/react-A.js"><a href="https://example.com/assets/x.js">x</a>`
    expect(filesNamed(html, SCOPE)).toEqual([
      `${SCOPE}assets/index-NEW.js`,
      `${SCOPE}assets/react-A.js`,
      `${SCOPE}assets/index-NEW.css`,
    ])
    expect(filesNamed('<h1>Sign in to the store’s Wi-Fi</h1>', SCOPE)).toEqual([])
  })

  it('clears this app’s older caches once a new deploy’s worker takes over, and no other site’s', () => {
    const names = ['first-course-0ffa4bb1460a2f12', 'first-course-9b48b46428ea6b89', 'pinpoint-noir-v3', 'workbox-precache-v2']
    expect(oldCaches(names, 'first-course-9b48b46428ea6b89')).toEqual(['first-course-0ffa4bb1460a2f12'])
  })

  it('keeps only files under the app', () => {
    expect(shellAddresses(SCOPE, ['', 'assets/a.js'])).toEqual([SCOPE, `${SCOPE}assets/a.js`])
    expect(() => shellAddresses(SCOPE, ['/other/a.js'])).toThrow('The app shell lists a file outside the app: /other/a.js')
    expect(() => shellAddresses(SCOPE, ['../other/a.js'])).toThrow('outside the app')
  })
})
