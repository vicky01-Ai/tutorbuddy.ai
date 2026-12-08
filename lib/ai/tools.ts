import vm from 'node:vm'
import type { FunctionTool, Tool, WebSearchTool } from 'openai/resources/responses/responses'
import type { DocumentContextPage } from '@/lib/ai/prompts'
import { retrieveRelevantDocumentContext } from '@/lib/ai/rag'
import type { IndexedDocumentChunk } from '@/lib/parsers/document-indexer'

export type TutorToolKind =
  | 'web_search'
  | 'file_analysis'
  | 'code_execution'
  | 'math_calculation'
  | 'data_analysis'
  | 'image_understanding'
  | 'document_retrieval'

export interface ChatAttachmentInput {
  kind: 'image' | 'file'
  name: string
  mimeType: string
  dataUrl?: string
  textContent?: string
}

export interface ToolSelectionResult {
  selectedKinds: TutorToolKind[]
  openAiTools: Tool[]
}

export interface ToolExecutionContext {
  pages: DocumentContextPage[]
  chunks: IndexedDocumentChunk[]
  attachments: ChatAttachmentInput[]
}

const MATH_CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
}

const MATH_FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  log: Math.log10,
  log10: Math.log10,
  ln: Math.log,
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  pow: Math.pow,
  min: Math.min,
  max: Math.max,
}

/**
 * Deterministic recursive-descent mathematical expression evaluator (no eval / Function).
 */
export function evaluateMathExpression(rawExpression: string): {
  ok: boolean
  result?: number
  formatted?: string
  error?: string
} {
  const expr = rawExpression.replace(/\s+/g, '').replace(/\*\*/g, '^')
  if (!expr) {
    return { ok: false, error: 'Empty math expression.' }
  }
  if (expr.length > 240) {
    return { ok: false, error: 'Expression exceeds 240 characters.' }
  }

  let pos = 0

  function peek(): string {
    return expr[pos] || ''
  }

  function consume(): string {
    return expr[pos++] || ''
  }

  function parseExpression(): number {
    let val = parseTerm()
    while (peek() === '+' || peek() === '-') {
      const op = consume()
      const rhs = parseTerm()
      val = op === '+' ? val + rhs : val - rhs
    }
    return val
  }

  function parseTerm(): number {
    let val = parsePower()
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume()
      const rhs = parsePower()
      if (op === '*') val *= rhs
      else if (op === '/') {
        if (rhs === 0) throw new Error('Division by zero')
        val /= rhs
      } else {
        if (rhs === 0) throw new Error('Modulo by zero')
        val %= rhs
      }
    }
    return val
  }

  function parsePower(): number {
    const base = parseUnary()
    if (peek() === '^') {
      consume()
      const exponent = parsePower()
      return Math.pow(base, exponent)
    }
    return base
  }

  function parseUnary(): number {
    if (peek() === '-') {
      consume()
      return -parseUnary()
    }
    if (peek() === '+') {
      consume()
      return parseUnary()
    }
    return parsePostfix()
  }

  function factorial(n: number): number {
    if (!Number.isInteger(n) || n < 0 || n > 170) {
      throw new Error('Factorial requires integer between 0 and 170')
    }
    let res = 1
    for (let i = 2; i <= n; i++) res *= i
    return res
  }

  function parsePostfix(): number {
    let val = parsePrimary()
    while (peek() === '!') {
      consume()
      val = factorial(val)
    }
    return val
  }

  function parsePrimary(): number {
    if (peek() === '(') {
      consume()
      const inner = parseExpression()
      if (consume() !== ')') throw new Error('Missing closing parenthesis')
      return inner
    }

    const numMatch = expr.slice(pos).match(/^(?:\d+\.?\d*|\.\d+)/)
    if (numMatch) {
      pos += numMatch[0].length
      return Number(numMatch[0])
    }

    const idMatch = expr.slice(pos).match(/^[A-Za-z_][A-Za-z0-9_]*/)
    if (idMatch) {
      const ident = idMatch[0].toLowerCase()
      pos += idMatch[0].length

      if (peek() === '(') {
        const fn = MATH_FUNCTIONS[ident]
        if (!fn) throw new Error(`Unsupported function: ${ident}`)
        consume() // '('
        const args: number[] = []
        if (peek() !== ')') {
          args.push(parseExpression())
          while (peek() === ',') {
            consume()
            args.push(parseExpression())
          }
        }
        if (consume() !== ')') throw new Error(`Expected closing ')' for ${ident}`)
        return fn(...args)
      }

      if (ident in MATH_CONSTANTS) {
        return MATH_CONSTANTS[ident]
      }
      throw new Error(`Unknown symbol: ${ident}`)
    }

    throw new Error(`Unexpected token near "${expr.slice(pos, pos + 10)}"`)
  }

  try {
    const val = parseExpression()
    if (pos < expr.length) {
      return { ok: false, error: `Unexpected trailing characters: ${expr.slice(pos)}` }
    }
    if (!Number.isFinite(val)) {
      return { ok: false, error: 'Result is not finite.' }
    }
    const rounded = Number.isInteger(val) ? val : Number(val.toPrecision(12))
    return { ok: true, result: rounded, formatted: String(rounded) }
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid math expression.',
    }
  }
}

/**
 * Isolated JavaScript sandbox using node:vm with zero filesystem/network/process globals
 * and strict timeout enforcement.
 */
export function runIsolatedJsSandbox(code: string): {
  ok: boolean
  logs: string[]
  returnValue: string
  error?: string
} {
  if (!code || !code.trim()) {
    return { ok: false, logs: [], returnValue: '', error: 'Code input cannot be empty.' }
  }
  if (code.length > 6000) {
    return { ok: false, logs: [], returnValue: '', error: 'Code snippet exceeds 6000 characters.' }
  }

  const logs: string[] = []
  const formatVal = (val: unknown): string => {
    if (typeof val === 'string') return val
    try {
      return JSON.stringify(val)
    } catch {
      return String(val)
    }
  }

  const sandbox = {
    Math,
    JSON,
    Array,
    Object,
    Number,
    String,
    Boolean,
    Date,
    RegExp,
    Map,
    Set,
    console: {
      log: (...args: unknown[]) => {
        if (logs.length < 40) logs.push(args.map(formatVal).join(' '))
      },
      warn: (...args: unknown[]) => {
        if (logs.length < 40) logs.push(args.map(formatVal).join(' '))
      },
      error: (...args: unknown[]) => {
        if (logs.length < 40) logs.push(args.map(formatVal).join(' '))
      },
    },
  }

  const context = vm.createContext(sandbox, {
    codeGeneration: { strings: false, wasm: false },
  })

  try {
    const wrapped = `(function() {\n${code}\n})()`
    const result = vm.runInContext(wrapped, context, {
      timeout: 650,
    })

    return {
      ok: true,
      logs,
      returnValue: result !== undefined ? formatVal(result) : 'undefined',
    }
  } catch (err: unknown) {
    return {
      ok: false,
      logs,
      returnValue: '',
      error: err instanceof Error ? err.message : 'Execution failed.',
    }
  }
}

/**
 * Computes descriptive statistics & optional linear regression over numeric arrays or CSV text.
 */
export function analyzeNumericDataset(params: {
  values?: number[]
  csvText?: string
  pairs?: Array<{ x: number; y: number }>
}): {
  ok: boolean
  count: number
  sum?: number
  mean?: number
  median?: number
  min?: number
  max?: number
  variance?: number
  stdDev?: number
  regression?: { slope: number; intercept: number; rSquared: number }
  error?: string
} {
  let nums = Array.isArray(params.values)
    ? params.values.filter(v => typeof v === 'number' && Number.isFinite(v))
    : []

  if (nums.length === 0 && params.csvText) {
    const extracted = params.csvText
      .split(/[\s,;|\n]+/)
      .map(s => Number(s.trim()))
      .filter(n => Number.isFinite(n))
    nums = extracted
  }

  if (params.pairs && params.pairs.length >= 2) {
    const validPairs = params.pairs.filter(
      p => Number.isFinite(p.x) && Number.isFinite(p.y)
    )
    if (validPairs.length >= 2) {
      const n = validPairs.length
      const sumX = validPairs.reduce((s, p) => s + p.x, 0)
      const sumY = validPairs.reduce((s, p) => s + p.y, 0)
      const meanX = sumX / n
      const meanY = sumY / n
      let num = 0
      let denX = 0
      let denY = 0
      for (const p of validPairs) {
        const dx = p.x - meanX
        const dy = p.y - meanY
        num += dx * dy
        denX += dx * dx
        denY += dy * dy
      }
      const slope = denX === 0 ? 0 : num / denX
      const intercept = meanY - slope * meanX
      const rSquared = denX === 0 || denY === 0 ? 0 : (num * num) / (denX * denY)

      if (nums.length === 0) nums = validPairs.map(p => p.y)

      const base = analyzeNumericDataset({ values: nums })
      return {
        ...base,
        regression: {
          slope: Number(slope.toFixed(4)),
          intercept: Number(intercept.toFixed(4)),
          rSquared: Number(rSquared.toFixed(4)),
        },
      }
    }
  }

  if (nums.length === 0) {
    return { ok: false, count: 0, error: 'No valid numeric values provided for data analysis.' }
  }

  const sorted = [...nums].sort((a, b) => a - b)
  const count = sorted.length
  const sum = sorted.reduce((acc, v) => acc + v, 0)
  const mean = sum / count
  const mid = Math.floor(count / 2)
  const median = count % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
  const variance = sorted.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / count
  const stdDev = Math.sqrt(variance)

  return {
    ok: true,
    count,
    sum: Number(sum.toFixed(4)),
    mean: Number(mean.toFixed(4)),
    median: Number(median.toFixed(4)),
    min: sorted[0],
    max: sorted[count - 1],
    variance: Number(variance.toFixed(4)),
    stdDev: Number(stdDev.toFixed(4)),
  }
}

const WEB_SEARCH_TOOL: WebSearchTool = {
  type: 'web_search',
}

const CALCULATE_MATH_TOOL: FunctionTool = {
  type: 'function',
  name: 'calculate_math',
  description:
    'Evaluates mathematical formulas, arithmetic, powers, factorials, logarithms, and trigonometry accurately without rounding mistakes.',
  strict: true,
  parameters: {
    type: 'object',
    properties: {
      expression: {
        type: 'string',
        description: 'Mathematical expression such as "(12 * 45) / sqrt(81) + 2^5" or "sin(pi / 4)".',
      },
    },
    required: ['expression'],
    additionalProperties: false,
  },
}

const EXECUTE_CODE_TOOL: FunctionTool = {
  type: 'function',
  name: 'execute_code_sandbox',
  description:
    'Executes pure JavaScript code inside an isolated CPU-only sandbox and returns console.log output and return value to verify algorithms or debug behavior.',
  strict: true,
  parameters: {
    type: 'object',
    properties: {
      code: {
        type: 'string',
        description: 'Self-contained JavaScript snippet using return or console.log().',
      },
    },
    required: ['code'],
    additionalProperties: false,
  },
}

const DATA_ANALYSIS_TOOL: FunctionTool = {
  type: 'function',
  name: 'analyze_dataset',
  description:
    'Computes exact descriptive statistics (count, sum, mean, median, min, max, variance, standard deviation, regression) over numeric arrays or CSV text.',
  strict: true,
  parameters: {
    type: 'object',
    properties: {
      values: {
        type: 'array',
        items: { type: 'number' },
        description: 'Array of numeric observations.',
      },
      csvText: {
        type: 'string',
        description: 'Optional comma/newline separated numeric string.',
      },
    },
    required: ['values', 'csvText'],
    additionalProperties: false,
  },
}

const DOCUMENT_RETRIEVAL_TOOL: FunctionTool = {
  type: 'function',
  name: 'retrieve_document_passages',
  description:
    'Searches the indexed study PDF/document semantically and returns the highest-scoring passages with exact page numbers for citations.',
  strict: true,
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'Focused search query or concept to locate in the student document.',
      },
    },
    required: ['query'],
    additionalProperties: false,
  },
}

const FILE_ANALYSIS_TOOL: FunctionTool = {
  type: 'function',
  name: 'analyze_attached_file',
  description:
    'Inspects attached text, CSV, JSON, Markdown, or source-code files provided in the chat turn and extracts structural metrics, line counts, keys, and content preview.',
  strict: true,
  parameters: {
    type: 'object',
    properties: {
      fileName: {
        type: 'string',
        description: 'Name of the attached file to inspect (or empty string for first file).',
      },
    },
    required: ['fileName'],
    additionalProperties: false,
  },
}

/**
 * Selects only the tools appropriate for the user's question and attachments.
 */
export function selectToolsForQuery(options: {
  query: string
  hasDocument: boolean
  attachments?: ChatAttachmentInput[]
  enableWebSearch?: boolean
}): ToolSelectionResult {
  const qLower = options.query.toLowerCase()
  const attachments = options.attachments || []
  const hasImage = attachments.some(a => a.kind === 'image')
  const hasFile = attachments.some(a => a.kind === 'file')

  const selectedKinds: TutorToolKind[] = []
  const openAiTools: Tool[] = []

  if (hasImage) {
    selectedKinds.push('image_understanding')
  }

  if (hasFile || /\b(attached file|uploaded file|csv|json|parse file|inspect file)\b/i.test(qLower)) {
    selectedKinds.push('file_analysis')
    openAiTools.push(FILE_ANALYSIS_TOOL)
  }

  if (options.hasDocument) {
    selectedKinds.push('document_retrieval')
    openAiTools.push(DOCUMENT_RETRIEVAL_TOOL)
  }

  const wantsWebSearch =
    options.enableWebSearch !== false &&
    /\b(latest|recent|today|current|news|2025|2026|now|live|weather|stock|price|search web|online|real-time|who won|release date|current version)\b/i.test(
      qLower
    )

  if (wantsWebSearch) {
    selectedKinds.push('web_search')
    openAiTools.push(WEB_SEARCH_TOOL)
  }

  const wantsMath =
    /\b(calculate|compute|solve|equation|derivative|integral|sqrt|factorial|mean|variance|probability|quadratic|algebra|percentage|ratio)\b/i.test(
      qLower
    ) || /[0-9]+\s*[-+*/^]\s*[0-9]+/.test(qLower)

  if (wantsMath) {
    selectedKinds.push('math_calculation')
    openAiTools.push(CALCULATE_MATH_TOOL)
  }

  const wantsDataAnalysis =
    /\b(dataset|csv|statistics|variance|standard deviation|regression|correlation|median|mean|outlier|distribution|analyze data|metrics)\b/i.test(
      qLower
    ) || (hasFile && attachments.some(a => /\.(csv|json)$/i.test(a.name)))

  if (wantsDataAnalysis) {
    selectedKinds.push('data_analysis')
    openAiTools.push(DATA_ANALYSIS_TOOL)
  }

  const wantsCodeExec =
    /\b(run code|execute|test this code|dry run|output of|trace|debug|javascript|typescript|python|algorithm|complexity|time complexity|sort|binary search)\b/i.test(
      qLower
    )

  if (wantsCodeExec) {
    selectedKinds.push('code_execution')
    openAiTools.push(EXECUTE_CODE_TOOL)
  }

  return { selectedKinds, openAiTools }
}

/**
 * Executes an OpenAI Responses API function tool call deterministically on the server.
 */
export async function executeTutorToolCall(
  name: string,
  rawArgsJson: string,
  context: ToolExecutionContext
): Promise<string> {
  let args: Record<string, unknown> = {}
  try {
    args = rawArgsJson ? (JSON.parse(rawArgsJson) as Record<string, unknown>) : {}
  } catch {
    return JSON.stringify({ ok: false, error: 'Malformed JSON arguments.' })
  }

  switch (name) {
    case 'calculate_math': {
      const expr = typeof args.expression === 'string' ? args.expression : ''
      return JSON.stringify(evaluateMathExpression(expr))
    }

    case 'execute_code_sandbox': {
      const code = typeof args.code === 'string' ? args.code : ''
      return JSON.stringify(runIsolatedJsSandbox(code))
    }

    case 'analyze_dataset': {
      const values = Array.isArray(args.values)
        ? (args.values.filter(v => typeof v === 'number') as number[])
        : undefined
      const csvText = typeof args.csvText === 'string' ? args.csvText : undefined
      return JSON.stringify(analyzeNumericDataset({ values, csvText }))
    }

    case 'retrieve_document_passages': {
      const query = typeof args.query === 'string' ? args.query : ''
      const rag = await retrieveRelevantDocumentContext({
        query,
        pages: context.pages,
        chunks: context.chunks,
        topK: 6,
      })
      return JSON.stringify({
        matchLevel: rag.matchLevel,
        passages: rag.hits.map(h => ({
          pageNumber: h.pageNumber,
          sectionTitle: h.sectionTitle,
          content: h.content,
          score: h.score,
        })),
      })
    }

    case 'analyze_attached_file': {
      const requestedName = typeof args.fileName === 'string' ? args.fileName.trim() : ''
      const fileAtt =
        context.attachments.find(
          a => a.kind === 'file' && (!requestedName || a.name === requestedName)
        ) || context.attachments.find(a => a.kind === 'file')

      if (!fileAtt || !fileAtt.textContent) {
        return JSON.stringify({ ok: false, error: 'No text/data file attachment found.' })
      }

      const lines = fileAtt.textContent.split('\n')
      return JSON.stringify({
        ok: true,
        name: fileAtt.name,
        mimeType: fileAtt.mimeType,
        lineCount: lines.length,
        charCount: fileAtt.textContent.length,
        preview: fileAtt.textContent.slice(0, 6000),
      })
    }

    default:
      return JSON.stringify({ ok: false, error: `Unknown tool: ${name}` })
  }
}
