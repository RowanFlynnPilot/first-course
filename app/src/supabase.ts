// The two Supabase clients the app uses: Auth (accounts and the session)
// and the Data API (the tables and finish_shopping). supabase-js would bring
// Realtime, Storage and Functions too, which the app never calls: a third of
// the download on weak signal.

import { AuthClient, isAuthRetryableFetchError } from '@supabase/auth-js'
import { PostgrestClient } from '@supabase/postgrest-js'
import type { Database } from './database.types'

const url: string | undefined = import.meta.env.VITE_SUPABASE_URL
const key: string | undefined = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  throw new Error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy app/.env.example to app/.env and fill in both.',
  )
}

// An email link (confirming an account, resetting a password) sends the cook
// back with its result in the hash, where the hash router would take it for a
// page. It is read here and taken out of the address with replaceState, so
// neither the tokens nor an error stay one Back away in the history. The
// client is told not to look at the address itself.
const landing = new URLSearchParams(window.location.hash.slice(1))
const accessToken = landing.get('access_token')
const refreshToken = landing.get('refresh_token')
const failed = landing.has('error') || landing.has('error_code') || landing.has('error_description')
if ((accessToken !== null && refreshToken !== null) || failed) {
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
}

/**
 * An email link that brought the cook here carrying a session, or null. The
 * app asks Supabase whose it is (`linkOwner`) and asks the cook before
 * signing in with it: anyone can send a link carrying their own account's
 * tokens. A link that also carries an error signs no one in: it says it failed.
 */
export const emailLink =
  accessToken !== null && refreshToken !== null && !failed
    ? { accessToken, refreshToken, recovery: landing.get('type') === 'recovery' }
    : null

/** The cook arrived from a password reset link, so the app asks for a new password first. */
export const fromPasswordReset = emailLink?.recovery === true

/**
 * Why an email link that brought the cook here failed, in the app's own words,
 * or null. The link's own text is never shown: anyone can write a link.
 */
export const linkError = failed
  ? landing.get('error_code') === 'otp_expired'
    ? 'That email link has expired.'
    : 'That email link did not work.'
  : null

/** How long any request may take before it fails and says so. On weak signal a request can otherwise wait for minutes. */
const REQUEST_TIMEOUT_MS = 15_000

function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
}

const publishableKey: string = key
const base = new URL(url)
const authUrl = new URL('auth/v1', base).href
const storageKey = `sb-${base.hostname.split('.')[0]}-auth-token`

/**
 * Accounts and the session. The session is kept under the key supabase-js
 * used, so a cook signed in before the app stopped using it stays signed in.
 * It does not read the address bar: the email link is read above.
 */
export const auth = new AuthClient({
  url: authUrl,
  headers: { Authorization: `Bearer ${publishableKey}`, apikey: publishableKey },
  storageKey,
  autoRefreshToken: true,
  persistSession: true,
  detectSessionInUrl: false,
  fetch: fetchWithTimeout,
})

/**
 * The account whose sign-in this phone holds, or null with none: which
 * kitchen the phone kept (lib/snapshot.ts) to draw before the auth client has
 * answered, and while a sign-in past its hour waits for signal to renew.
 *
 * Read from what the auth client stores under the app's own key, because
 * nothing else can say it then: the client reports no session at all until
 * the renewal gets through, and asking Supabase whose token it is needs the
 * signal there is none of. Only the account id is read, never the tokens,
 * and nothing is sent with it: it picks which of this phone's own stored
 * kitchens to draw, from the same storage it was read from. Whether the cook
 * is signed in is still the auth client's to say, and the kitchen loads
 * nothing until it does (App.tsx).
 */
export function storedAccount(): string | null {
  const stored = localStorage.getItem(storageKey)
  if (stored === null) return null
  const session = JSON.parse(stored) as { user?: { id?: unknown } } | null
  const id = session?.user?.id
  if (typeof id !== 'string' || !ACCOUNT_ID.test(id)) throw new Error('The sign-in stored on this phone names no account')
  return id
}

/** Supabase's account ids are UUIDs. */
const ACCOUNT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Every Data API request carries the key, and the signed-in cook's token, so
 * row-level security knows whose rows. With no token to send (no signal to
 * renew one that ran out, or signed out meanwhile) the request fails here,
 * in words plainMessage knows, rather than go out as nobody and be refused.
 */
async function fetchAsTheCook(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const { data, error } = await auth.getSession()
  if (error) throw error
  if (data.session === null) throw new Error('You are signed out on this phone.')
  const headers = new Headers(init?.headers)
  headers.set('apikey', publishableKey)
  headers.set('Authorization', `Bearer ${data.session.access_token}`)
  return fetchWithTimeout(input, { ...init, headers })
}

/**
 * The tables and the database function, typed from the migrations
 * (database.types.ts). The client would retry a read three more times after
 * a failure, a timeout included, so a read on weak signal took a minute to
 * say "No connection": every screen has its own Try again instead.
 */
export const db = new PostgrestClient<Database>(new URL('rest/v1', base).href, { fetch: fetchAsTheCook, retry: false })

/** An email link failed for want of signal: its tokens are still good, so the app offers Try again. */
export class LinkUnreachable extends Error {}

/**
 * Who an email link's token really signs in, as Supabase says: the token is
 * checked on the server, so a link carrying a forged one (anyone can write a
 * token that names any email) fails here. Never read the token's own claims.
 * Asked with a plain request, not the auth client, which signs out the cook
 * signed in here when the server refuses a token it was handed.
 */
export async function linkOwner(link: NonNullable<typeof emailLink>): Promise<{ id: string; email: string | null }> {
  const didNotWork = new Error('That email link did not work.')
  // A token is three base64url parts, about a kilobyte. Anything else is not one: some characters would
  // make the browser refuse the request before it is sent, and a huge one a server may refuse unread,
  // either of which would look like no signal for ever.
  if (link.accessToken.length > TOKEN_MAX || !JWT_SHAPE.test(link.accessToken)) throw didNotWork
  const noAnswer = new LinkUnreachable('No connection, so the email link could not be checked. Check your signal and try again.')
  let response: Response
  try {
    response = await fetchWithTimeout(`${authUrl}/user`, {
      headers: { apikey: publishableKey, Authorization: `Bearer ${link.accessToken}` },
    })
  } catch {
    throw noAnswer
  }
  // Supabase down, overloaded or slow, or too many requests from here, is not a bad link: it is kept for Try again.
  if (response.status >= 500 || response.status === 408 || response.status === 429) throw noAnswer
  if (!response.ok) throw didNotWork
  let user: { id?: unknown; email?: unknown } | null
  try {
    user = (await response.json()) as { id?: unknown; email?: unknown } | null
  } catch (cause) {
    // An answer that is not JSON was not the user it should be; any other failure is the answer
    // that stopped arriving (the 15-second limit, or the signal dropped partway).
    throw cause instanceof SyntaxError ? didNotWork : noAnswer
  }
  if (typeof user?.id !== 'string') throw didNotWork
  // An account with no email (a phone sign-in, if one is ever turned on) has the empty string.
  return { id: user.id, email: typeof user.email === 'string' && user.email !== '' ? user.email : null }
}

/** A JSON web token's shape: header, claims and signature, each base64url. */
const JWT_SHAPE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/
/** Supabase's access tokens are about a kilobyte; one this long is not one of them. */
const TOKEN_MAX = 8192

/**
 * Signs in with an email link's tokens, as the account `linkOwner` said they
 * are. Rejects with why it failed. A token past its hour is renewed first, and
 * the auth client joins a renewal already on its way for the account signed in
 * here, which would leave that account signed in: the account is checked.
 */
export async function signInFromLink(link: NonNullable<typeof emailLink>, owner: string): Promise<void> {
  const { data, error } = await auth.setSession({ access_token: link.accessToken, refresh_token: link.refreshToken })
  if (error === null) {
    if (data.user?.id !== owner) throw new Error('That email link did not sign you in.')
    return
  }
  if (isAuthRetryableFetchError(error)) {
    throw new LinkUnreachable('No connection, so the email link could not sign you in. Check your signal and try again.')
  }
  throw new Error('That email link did not sign you in.')
}
