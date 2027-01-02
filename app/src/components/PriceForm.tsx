import { useId, useState, type FormEvent } from 'react'
import { formatCents, PACKAGE_PRICE_WORDS, parseCents, PRICE_ASK_FACTOR, type PriceWords } from '../lib/format'
import { useWrite } from './useWrite'
import { ErrorNotice, Saving } from './WriteStatus'

/** Correcting a price: a package on the grocery list, or a dish on its page. `onClose` puts focus back on the price. */
export function PriceForm({
  label,
  note,
  words = PACKAGE_PRICE_WORDS,
  sum,
  current,
  estimate,
  onSave,
  onReset,
  onClose,
}: {
  label: string
  /** What the price is for: "What you paid for one 4 oz tub". */
  note: string
  /** What the form says to a price it cannot take. */
  words?: PriceWords
  /** What the typed price comes to, said under the field as it is typed: a menu price with its fees and tip. */
  sum?: (cents: number) => string
  current: number
  /** The app's own price, to go back to, or null when it is the one standing. */
  estimate: number | null
  onSave: (cents: number) => Promise<void>
  onReset: () => Promise<void>
  onClose: () => void
}) {
  const [value, setValue] = useState((current / 100).toFixed(2))
  const { busy, error, run } = useWrite()
  const errorId = useId()
  const sumId = useId()
  const typed = centsOrNull(value, words)

  function save(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      const cents = parseCents(value, words)
      // Nothing changed: no correction to keep, and none is stored that would pin today's estimate.
      if (cents === current) {
        onClose()
        return
      }
      // One slip ("950" for 9.50) would rewrite every kept total and the badges that count them.
      const usual = estimate ?? current
      const farOff = cents > usual * PRICE_ASK_FACTOR || cents * PRICE_ASK_FACTOR < usual
      if (farOff && !window.confirm(`That is ${formatCents(cents)}. The estimate is ${formatCents(usual)}. Save ${formatCents(cents)}?`)) return
      await onSave(cents)
      onClose()
    })
  }

  return (
    <form className="price-form" onSubmit={save}>
      <label className="field">
        {label}
        <span className="row-note">{note}</span>
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          // The price was just tapped to correct it: the cursor goes straight to it.
          autoFocus
          value={value}
          aria-invalid={error !== null}
          aria-describedby={error !== null ? errorId : sum === undefined ? undefined : sumId}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      {sum !== undefined && (
        <p className="row-note price-sum" id={sumId}>
          {typed === null ? '' : sum(typed)}
        </p>
      )}
      <ErrorNotice error={error} id={errorId} />
      <div className="actions">
        <button className="button" type="submit" aria-disabled={busy}>
          Save price
        </button>
        <button className="button button-quiet" type="button" aria-disabled={busy} onClick={() => busy || onClose()}>
          Cancel
        </button>
        <Saving busy={busy} />
      </div>
      {estimate !== null && (
        <button
          className="link-button"
          type="button"
          aria-disabled={busy}
          onClick={() =>
            void run(async () => {
              await onReset()
              onClose()
            })
          }
        >
          Go back to the estimate, {formatCents(estimate)}
        </button>
      )}
    </form>
  )
}

/** The price typed so far, or null while it is not one yet. */
function centsOrNull(value: string, words: PriceWords): number | null {
  try {
    return parseCents(value, words)
  } catch {
    return null
  }
}
