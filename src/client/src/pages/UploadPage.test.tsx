import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import UploadPage from './UploadPage'

describe('UploadPage', () => {
  it('shows the upload heading', () => {
    render(<UploadPage />)
    expect(
      screen.getByRole('heading', { level: 2, name: 'Upload a sketch' }),
    ).toBeInTheDocument()
  })
})
