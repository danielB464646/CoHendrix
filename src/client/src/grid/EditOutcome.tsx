import type { EditResult } from '../api/types'

interface EditOutcomeProps {
  result: EditResult
}

// What came back for a request: a checked patch, or why nothing changed (FR17).
export default function EditOutcome({ result }: EditOutcomeProps) {
  const { patch, check, reason } = result
  if (result.outcome === 'verified' && patch) {
    return (
      <section aria-labelledby="outcome-heading" role="status">
        <h3 id="outcome-heading">Edit ready: it touches no protected bar</h3>
        <p>
          {patch.added.length} added, {patch.removed.length} removed,{' '}
          {patch.changed.length} changed.
        </p>
      </section>
    )
  }
  const violations = check?.violations ?? []
  return (
    <section aria-labelledby="outcome-heading" role="alert">
      <h3 id="outcome-heading">Nothing was changed</h3>
      <p>{reason}</p>
      {violations.length > 0 && (
        <ul>
          {violations.map((violation, index) => (
            <li key={index}>
              {violation.bar !== null && <strong>Bar {violation.bar}: </strong>}
              {violation.reason}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
