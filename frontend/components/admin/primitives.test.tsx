import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { msg } from '@/test/render-intl'
import { EmptyState, PageHeader, ToneBadge } from './primitives'
import { StatList } from './StatList'
import { Tabs } from './Tabs'

describe('PageHeader', () => {
  it('the longer explanation is on the page but closed, and there is none without one', () => {
    const { rerender } = render(<PageHeader title="Users" help={<p>The long story.</p>} />)

    const summary = screen.getByText(msg('Admin.common.aboutPage'))
    expect(summary.closest('details')).not.toHaveAttribute('open')
    expect(screen.getByText('The long story.')).toBeInTheDocument()

    rerender(<PageHeader title="Users" />)
    expect(screen.queryByText(msg('Admin.common.aboutPage'))).toBeNull()
  })
})

describe('ToneBadge', () => {
  it('the mark is filled or hollow, hidden from assistive technology, and always beside its word', () => {
    render(
      <>
        <ToneBadge label="Published" tone="text-emerald-700" />
        <ToneBadge label="Draft" tone="text-amber-700" hollow />
      </>,
    )

    const mark = (label: string) => screen.getByText(label).firstElementChild!
    expect(mark('Published')).toHaveClass('bg-current', 'text-emerald-700')
    expect(mark('Draft')).not.toHaveClass('bg-current')
    expect(mark('Draft')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('EmptyState', () => {
  it('the title can take the focus only when it is the target after the last row was removed', () => {
    const { rerender } = render(<EmptyState title="Nothing yet." focusTarget />)
    expect(screen.getByText('Nothing yet.')).toHaveAttribute('tabindex', '-1')
    rerender(<EmptyState title="Nothing yet." />)
    expect(screen.getByText('Nothing yet.')).not.toHaveAttribute('tabindex')
  })
})

describe('Tabs', () => {
  it('links in a named nav: label then number then state in the name, one of them the current page', () => {
    render(
      <Tabs
        label="Status"
        tabs={[
          { key: 'all', href: '/admin', label: 'All', count: '18', current: true },
          { key: 'vi', href: '/admin?vi', label: 'Vietnamese', state: <span>Saved</span>, current: false },
        ]}
        end="Views 0"
      />,
    )

    const nav = screen.getByRole('navigation', { name: 'Status' })
    expect(within(nav).getByRole('link', { name: 'All 18' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'Vietnamese Saved' })).not.toHaveAttribute('aria-current')
    // Outside the part that scrolls sideways: a long number would be cut at the edge of a phone.
    expect(within(nav).getByRole('link', { name: 'All 18' }).parentElement).toHaveClass('overflow-x-auto')
    expect(within(nav).getByRole('link', { name: 'All 18' }).parentElement).not.toContainElement(within(nav).getByText('Views 0'))
  })
})

describe('StatList', () => {
  it('each number is the definition of its label', () => {
    render(<StatList stats={[{ label: 'Views', value: '1,234' }]} />)
    expect(screen.getByRole('term')).toHaveTextContent('Views')
    expect(screen.getByRole('definition')).toHaveTextContent('1,234')
  })
})
