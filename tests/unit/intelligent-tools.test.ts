// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import {
  analyzeNumericDataset,
  evaluateMathExpression,
  executeTutorToolCall,
  runIsolatedJsSandbox,
  selectToolsForQuery,
} from '@/lib/ai/tools'
import { formatConversationInput, streamOpenAIResponse } from '@/lib/ai/openai-responses'
import type OpenAI from 'openai'

describe('Phase 6 – Intelligent Tool System', () => {
  it('evaluates mathematical expressions accurately without eval', () => {
    expect(evaluateMathExpression('(12 * 5) + sqrt(81) - 2^3').result).toBe(61)
    expect(evaluateMathExpression('5!').result).toBe(120)
    expect(evaluateMathExpression('round(sin(pi / 2) * 100)').result).toBe(100)
    expect(evaluateMathExpression('10 / 0').ok).toBe(false)
  })

  it('executes JavaScript inside isolated CPU sandbox and blocks forbidden host globals', () => {
    const okRun = runIsolatedJsSandbox('const x = [1,2,3].map(n => n * 2); console.log(x.join(",")); return x.reduce((a,b)=>a+b, 0);')
    expect(okRun.ok).toBe(true)
    expect(okRun.logs).toEqual(['2,4,6'])
    expect(okRun.returnValue).toBe('12')

    const blocked = runIsolatedJsSandbox('return typeof process + ":" + typeof require;')
    expect(blocked.ok).toBe(true)
    expect(blocked.returnValue).toBe('undefined:undefined')
  })

  it('computes dataset descriptive statistics and linear regression', () => {
    const stats = analyzeNumericDataset({ values: [10, 20, 30, 40, 50] })
    expect(stats.ok).toBe(true)
    expect(stats.mean).toBe(30)
    expect(stats.median).toBe(30)
    expect(stats.min).toBe(10)
    expect(stats.max).toBe(50)

    const reg = analyzeNumericDataset({
      pairs: [
        { x: 1, y: 3 },
        { x: 2, y: 5 },
        { x: 3, y: 7 },
      ],
    })
    expect(reg.regression?.slope).toBe(2)
    expect(reg.regression?.intercept).toBe(1)
    expect(reg.regression?.rSquared).toBe(1)
  })

  it('dynamically selects appropriate tools based on question and attachments', () => {
    const mathWeb = selectToolsForQuery({
      query: 'Search latest 2026 inflation data and calculate percentage growth',
      hasDocument: false,
    })
    expect(mathWeb.selectedKinds).toContain('web_search')
    expect(mathWeb.selectedKinds).toContain('math_calculation')
    expect(mathWeb.selectedKinds).not.toContain('document_retrieval')

    const multimodal = selectToolsForQuery({
      query: 'Explain this diagram and analyze attached CSV statistics',
      hasDocument: true,
      attachments: [
        { kind: 'image', name: 'chart.png', mimeType: 'image/png', dataUrl: 'data:image/png;base64,AAA' },
        { kind: 'file', name: 'scores.csv', mimeType: 'text/csv', textContent: '10,20,30' },
      ],
    })
    expect(multimodal.selectedKinds).toContain('image_understanding')
    expect(multimodal.selectedKinds).toContain('file_analysis')
    expect(multimodal.selectedKinds).toContain('data_analysis')
    expect(multimodal.selectedKinds).toContain('document_retrieval')
  })

  it('executes document retrieval and file analysis tool calls cleanly', async () => {
    const context = {
      pages: [{ pageNumber: 2, content: 'Bayes theorem computes posterior probability.' }],
      chunks: [
        {
          pageNumber: 2,
          chunkIndex: 0,
          sectionTitle: 'Probability',
          content: 'Bayes theorem computes posterior probability.',
          keywords: ['bayes', 'theorem', 'posterior'],
        },
      ],
      attachments: [
        {
          kind: 'file' as const,
          name: 'notes.txt',
          mimeType: 'text/plain',
          textContent: 'Line 1\nLine 2',
        },
      ],
    }

    const ragRaw = await executeTutorToolCall(
      'retrieve_document_passages',
      JSON.stringify({ query: 'Bayes theorem' }),
      context
    )
    const ragParsed = JSON.parse(ragRaw)
    expect(ragParsed.passages[0].pageNumber).toBe(2)

    const fileRaw = await executeTutorToolCall(
      'analyze_attached_file',
      JSON.stringify({ fileName: 'notes.txt' }),
      context
    )
    const fileParsed = JSON.parse(fileRaw)
    expect(fileParsed.ok).toBe(true)
    expect(fileParsed.lineCount).toBe(2)
  })

  it('formats multimodal input images and handles iterative Responses API tool calling', async () => {
    const formatted = formatConversationInput(
      [{ role: 'user', content: 'What is in this chart?' }],
      24,
      32000,
      [{ kind: 'image', name: 'chart.png', mimeType: 'image/png', dataUrl: 'data:image/png;base64,AAA' }]
    )
    const firstItem = formatted[0] as { content: Array<{ type: string }> }
    const content = firstItem.content
    expect(Array.isArray(content)).toBe(true)
    expect(content.some(p => p.type === 'input_image')).toBe(true)

    let callCount = 0
    const createMock = vi.fn(async () => {
      callCount++
      if (callCount === 1) {
        return (async function* () {
          yield { type: 'response.created', response: { id: 'resp_tool_1' } }
          yield {
            type: 'response.output_item.done',
            item: {
              type: 'function_call',
              call_id: 'call_math_1',
              name: 'calculate_math',
              arguments: '{"expression":"12*12"}',
            },
          }
          yield { type: 'response.completed', response: { id: 'resp_tool_1', output_text: '' } }
        })()
      }
      return (async function* () {
        yield { type: 'response.created', response: { id: 'resp_tool_2' } }
        yield { type: 'response.output_text.delta', delta: '12 * 12 equals 144.' }
        yield { type: 'response.completed', response: { id: 'resp_tool_2', output_text: '12 * 12 equals 144.' } }
      })()
    })

    const fakeClient = { responses: { create: createMock } } as unknown as OpenAI
    const onFinish = vi.fn()

    const stream = await streamOpenAIResponse({
      client: fakeClient,
      model: 'gpt-4.1',
      instructions: 'Be helpful.',
      messages: [{ role: 'user', content: 'What is 12 * 12?' }],
      onToolCall: (name, args) =>
        executeTutorToolCall(name, args, { pages: [], chunks: [], attachments: [] }),
      onFinish,
    })

    const reader = stream.getReader()
    const decoder = new TextDecoder()
    let output = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      output += decoder.decode(value, { stream: true })
    }

    expect(createMock).toHaveBeenCalledTimes(2)
    expect(output).toBe('12 * 12 equals 144.')
    expect(onFinish).toHaveBeenCalledWith({
      text: '12 * 12 equals 144.',
      responseId: 'resp_tool_2',
      model: 'gpt-4.1',
    })
  })
})
