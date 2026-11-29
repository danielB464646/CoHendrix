import { useState } from 'react'
import type { Score } from './api/types'
import GridPage from './pages/GridPage'
import UploadPage from './pages/UploadPage'

type Page = 'upload' | 'grid'

const pages: { id: Page; label: string }[] = [
  { id: 'upload', label: 'Upload' },
  { id: 'grid', label: 'Grid' },
]

// App shell. A state switch instead of a router: there are two pages, and the
// grid shows a Score held in memory, so there is no URL worth linking to yet.
export default function App() {
  const [page, setPage] = useState<Page>('upload')
  // Set by the upload page once it can upload (S1-16).
  const [score] = useState<Score | null>(null)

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
        {page === 'upload' ? <UploadPage /> : <GridPage score={score} />}
      </main>
    </>
  )
}
