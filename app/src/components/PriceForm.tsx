import { useId, useState, type FormEvent } from 'react'
import { formatCents, parseCents } from '../lib/format'
import { useWrite } from './useWrite'
import { ErrorNotice, Saving } from './WriteStatus'

/** Correcting a price: a package on the grocery list, or a dish on its page. `onClose` puts focus back on the price. */
export function PriceForm({
  label,
  note,
  current,
  estimate,
  onSave,
  onReset,
  onClose,
}: {
  label: string
  /** What the price is for: "What you paid for one 4 oz tub". */
  note: string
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

  function save(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      await onSave(parseCents(value))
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
          aria-describedby={error === null ? undefined : errorId}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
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
