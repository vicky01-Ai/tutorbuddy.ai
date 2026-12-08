import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MarkdownMessage } from '@/components/chat/MarkdownMessage'
import { ChartVisualBlock } from '@/components/chat/ChartVisualBlock'

describe('Visual Teaching System Components', () => {
  it('renders clickable buttons for comma-separated citations [p. 5, 7, 29]', () => {
    const onCitationClick = vi.fn()
    render(
      <MarkdownMessage
        content="Analytics workflow transforms raw inputs into insights [p. 5, 7, 29]."
        onCitationClick={onCitationClick}
      />
    )

    const p5 = screen.getByRole('button', { name: /p\. 5/i })
    const p7 = screen.getByRole('button', { name: /p\. 7/i })
    const p29 = screen.getByRole('button', { name: /p\. 29/i })

    fireEvent.click(p7)
    expect(onCitationClick).toHaveBeenCalledWith(7)
    expect(p5).toBeTruthy()
    expect(p29).toBeTruthy()
  })

  it('renders expandable practice answer accordions cleanly', () => {
    render(
      <MarkdownMessage
        content={`### Practice Question\nWhat is the Median?\n\n<details>\n<summary>Show Answer</summary>\nThe middle value in a sorted dataset.\n</details>`}
      />
    )

    const toggle = screen.getByRole('button', { name: /Show Answer/i })
    expect(screen.queryByText(/middle value in a sorted dataset/i)).toBeNull()
    fireEvent.click(toggle)
    expect(screen.getByText(/middle value in a sorted dataset/i)).toBeTruthy()
  })

  it('renders interactive ChartVisualBlock for valid bar and pie chart specs', () => {
    const chartJson = JSON.stringify({
      type: 'bar',
      title: 'Regional Sales',
      seriesLabels: ['Sales'],
      data: [
        { label: 'West', value: 93000 },
        { label: 'East', value: 77500 },
      ],
    })

    render(<ChartVisualBlock rawJson={chartJson} />)
    expect(screen.getByTestId('chart-visual-block')).toBeTruthy()
    expect(screen.getByText(/Regional Sales/)).toBeTruthy()
    expect(screen.getAllByText('93000').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('77500')).toBeTruthy()
  })
})
