import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { handleColor, HEADS } from '@/lib/tool-art'
import { ToolArt } from './ToolArt'

const TOOL = { head: 0, handle: 1, ink: 2 }

describe('ToolArt', () => {
  it('is decoration in both positions, with no colour written into an attribute', () => {
    for (const mode of ['hung', 'lying'] as const) {
      const { container, unmount } = render(<ToolArt tool={TOOL} mode={mode} surface="board" silhouette />)
      const svg = container.querySelector('svg')!
      expect(svg).toHaveAttribute('aria-hidden', 'true')
      expect(svg).toHaveAttribute('focusable', 'false')
      expect(svg.innerHTML).not.toMatch(/\bfill="/)
      expect(svg.style.getPropertyValue('--handle')).toBe(handleColor(TOOL))
      unmount()
    }
  })

  it('the silhouette is the same shape as the tool, outside the layer that is lifted', () => {
    const { container } = render(<ToolArt tool={TOOL} mode="hung" surface="board" silhouette />)
    const outlines = [...container.querySelectorAll('path')].filter((path) => path.getAttribute('d') === HEADS[0]!.d)
    expect(outlines).toHaveLength(2)
    expect(outlines.filter((path) => path.closest('[data-tool]'))).toHaveLength(1)
  })
})
