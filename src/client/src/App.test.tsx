import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  it('shows the product name', () => {
    render(<App />)
    expect(
      screen.getByRole('heading', { level: 1, name: 'CoHendrix' }),
    ).toBeInTheDocument()
  })

  it('opens on the upload page and switches to the grid', () => {
    render(<App />)
    expect(
      screen.getByRole('heading', { name: 'Upload a sketch' }),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Grid' }))

    expect(
      screen.getByRole('heading', { name: 'Track × bar grid' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Grid' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })
})
