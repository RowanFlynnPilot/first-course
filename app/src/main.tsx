import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { watchDeploys } from './lib/deploy'
import './styles.css'

// Anything thrown while rendering lands here, on screen, with its message.
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch() {
    document.title = 'Something broke · First Course'
  }

  render() {
    if (this.state.error === null) return this.props.children
    return (
      <main className="page">
        <h1 className="title">Something broke</h1>
        <p className="notice notice-error" role="alert">
          {this.state.error.message}
        </p>
        <p className="section-note">Your saved cooks and lists are safe.</p>
        <div className="actions">
          <a className="button" href={import.meta.env.BASE_URL}>
            Back to the menu
          </a>
        </div>
      </main>
    )
  }
}

const root = document.getElementById('root')
if (!root) throw new Error('index.html is missing #root')

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

// The app shell on the phone (src/sw/), so the installed app opens with no signal. Built only into a
// production build. A service worker exists only on HTTPS and localhost, like the wake lock: the plain-HTTP
// address used to test on a phone has none, and opens only with signal. Registered after the page has loaded,
// so its downloads do not compete with the page's own; the browser checks sw.js with the server, past its
// cache, on every open (updateViaCache), which is how a new deploy is found; an app left open asks again
// when it is looked at after a while (lib/deploy.ts).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, {
      scope: import.meta.env.BASE_URL,
      updateViaCache: 'none',
    })
    watchDeploys()
    // Ask the phone not to clear what the app keeps (the shell, the kitchen, the cart) when space runs low.
    void navigator.storage.persist()
  })
}
