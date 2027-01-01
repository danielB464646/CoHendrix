import { useState } from 'react'
import { createAppApiClient } from './api'
import type { ApiClient, UploadedSketch } from './api/client'
import type { Score } from './api/types'
import GridPage from './pages/GridPage'
import UploadPage from './pages/UploadPage'

type Page = 'upload' | 'grid'

const pages: { id: Page; label: string }[] = [
  { id: 'upload', label: 'Upload' },
  { id: 'grid', label: 'Grid' },
]

const defaultApi = createAppApiClient()

interface AppProps {
  /** Defaults to the client from the environment; tests pass a stub. */
  api?: ApiClient
}

// App shell. A state switch instead of a router: there are two pages, and the
// grid shows a Score held in memory, so there is no URL worth linking to yet.
export default function App({ api = defaultApi }: AppProps) {
  const [page, setPage] = useState<Page>('upload')
  const [score, setScore] = useState<Score | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [uploads, setUploads] = useState(0)

  function handleSketchLoaded(sketch: UploadedSketch) {
    setScore(sketch.score)
    setNotice(sketch.notice)
    setUploads((count) => count + 1)
    setPage('grid')
  }

  return (
    <>
      <header>
        <h1>CoHendrix</h1>
        <nav aria-label="Pages">
          {pages.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-current={page === id ? 'page' : undefined}
              onClick={() => setPage(id)}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>
      <main>
        {page === 'upload' && (
          <UploadPage api={api} onSketchLoaded={handleSketchLoaded} />
        )}
        {/* Hidden, not removed: a running request and an edit that waits for a
            decision must still be there when the producer comes back. Each
            upload starts a new page. */}
        <div hidden={page !== 'grid'}>
          {notice && <p role="status">{notice}</p>}
          <GridPage
            key={uploads}
            score={score}
            onScoreChange={setScore}
            api={api}
            visible={page === 'grid'}
          />
        </div>
      </main>
    </>
  )
}
