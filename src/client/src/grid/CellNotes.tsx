import { memo } from 'react'
import { CELL_HEIGHT, CELL_WIDTH } from './notes'

// The notes of one bar, as in a small piano roll. For looking only. Memoised,
// because dragging over the grid renders every cell again.
export default memo(function CellNotes({ path }: { path: string }) {
  return (
    <svg
      viewBox={`0 0 ${CELL_WIDTH} ${CELL_HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  )
})
