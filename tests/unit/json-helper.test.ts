import { describe, it, expect } from 'vitest'
import { z } from 'zod'
import { parseAiJsonWithSchema, selectContextPages } from '@/lib/ai/json-helper'

describe('AI JSON Helper & Context Page Sampling', () => {
  const sampleSchema = z.object({
    title: z.string(),
    items: z.array(z.number()),
  })

  it('parses fenced JSON with prose preamble cleanly', () => {
    const raw = `Here is your generated JSON:\n\`\`\`json\n{"title": "Study Guide", "items": [1, 2, 3]}\n\`\`\`\nLet me know if you need more!`
    const res = parseAiJsonWithSchema(raw, sampleSchema)
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.title).toBe('Study Guide')
      expect(res.data.items).toEqual([1, 2, 3])
    }
  })

  it('returns clear validation error when schema does not match', () => {
    const raw = `{"title": 123, "items": "not-array"}`
    const res = parseAiJsonWithSchema(raw, sampleSchema)
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toContain('title')
    }
  })

  it('bounds huge page arrays evenly within maxPages', () => {
    const pages = Array.from({ length: 60 }, (_, i) => ({ pageNumber: i + 1, content: `Page ${i + 1}` }))
    const sampled = selectContextPages(pages, 20)
    expect(sampled.length).toBeLessThanOrEqual(20)
    expect(sampled[0].pageNumber).toBe(1)
    expect(sampled[sampled.length - 1].pageNumber).toBe(60)
  })
})
