import { describe, expect, it } from 'vitest'
import { CACHE_PREFIX } from '../sw/route'
import { SHELL_PREFIX, shellMovedOn } from './deploy'

const SITE = 'https://example.test/first-course/'

describe('a newer deploy, found while the app is open', () => {
  const page = [`${SITE}assets/index-aaa.js`, `${SITE}assets/react-bbb.js`, `${SITE}assets/index-ccc.css`]

  it('is not stale while the kept shell holds every file the page was built from', () => {
    // A page opened online just after a deploy: the worker that takes it over kept these same files.
    expect(shellMovedOn(page, new Set([SITE, ...page, `${SITE}fonts/atkinson.woff2`]))).toBe(false)
  })

  it('is stale once one of its files is gone from the shell: the code or the styles changed', () => {
    const newer = new Set([SITE, `${SITE}assets/index-ddd.js`, `${SITE}assets/react-bbb.js`, `${SITE}assets/index-ccc.css`])
    expect(shellMovedOn(page, newer)).toBe(true)
    expect(shellMovedOn(page, new Set([SITE, ...page.slice(0, 2), `${SITE}assets/index-eee.css`]))).toBe(true)
  })

  it('looks for the shell under the name the worker gives it', () => {
    expect(SHELL_PREFIX).toBe(CACHE_PREFIX)
  })

  it('is not stale for a page that names no files: there is nothing to have moved on from', () => {
    expect(shellMovedOn([], new Set([SITE]))).toBe(false)
  })
})
