import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import SettingsGroup from './SettingsGroup'

const details = () => screen.getByRole('region').querySelector('details')!

describe('SettingsGroup', () => {
  it('closed until wanted; the fact is on its line but not in the name of the region or the heading', () => {
    render(
      <SettingsGroup heading="Images" fact="2 images">
        <p>Content</p>
      </SettingsGroup>,
    )

    expect(details().open).toBe(false)
    expect(details().querySelector('summary')).toHaveTextContent('2 images')
    expect(screen.getByRole('region', { name: 'Images' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Images' })).not.toHaveAttribute('tabindex')
  })

  it('"defaultOpen" is read once: a later value neither opens nor closes the group', () => {
    const { rerender } = render(
      <SettingsGroup heading="Cover" defaultOpen>
        <p>Content</p>
      </SettingsGroup>,
    )
    expect(details().open).toBe(true)

    rerender(
      <SettingsGroup heading="Cover" defaultOpen={false}>
        <p>Content</p>
      </SettingsGroup>,
    )
    expect(details().open).toBe(true)
  })
})
