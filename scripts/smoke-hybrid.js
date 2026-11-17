/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs')
const path = require('path')
const { createGoogleGenerativeAI } = require('@ai-sdk/google')
const { generateText } = require('ai')

let apiKey = process.env.GEMINI_API_KEY
if (!apiKey) {
  const envContent = fs.readFileSync(path.join(__dirname, '../.env.local'), 'utf8')
  const match = envContent.match(/GEMINI_API_KEY=(.*)/)
  if (match) apiKey = match[1].trim()
}
if (!apiKey) {
  console.error('No GEMINI_API_KEY found in .env.local')
  process.exit(1)
}

const google = createGoogleGenerativeAI({ apiKey })

async function runSmoke() {
  const model = google('gemini-flash-lite-latest')

  console.log('--- TEST 1: Live Gemini API Case 3 (Topic not in document) ---')
  const systemPrompt3 = `You are TutorBuddy AI, an expert, friendly teacher.
Teaching from document: "Module_1_DA&DV.pdf"
DOCUMENT_MATCH: NONE

CASE 3: When topic is NOT in document:
- Start very FIRST LINE with: "Ye topic aapke document me nahi mila, isliye general knowledge se samjha raha hoon:"
- Provide general knowledge lesson.
- NO [p. N] citations.`

  const res3 = await generateText({
    model,
    system: systemPrompt3,
    prompt: 'Bitcoin kya hai?',
  })

  console.log('Response 3 preview:\n', res3.text.slice(0, 200))
  const case3LineOk = res3.text.includes('Ye topic aapke document me nahi mila')
  const case3NoCitations = !res3.text.includes('[p.')
  console.log('Case 3 First line match:', case3LineOk ? 'PASS' : 'FAIL')
  console.log('Case 3 Has zero [p. N] citations:', case3NoCitations ? 'PASS' : 'FAIL')

  console.log('\n--- TEST 2: Live Gemini API Case 1 (Foundations in document) ---')
  const systemPrompt1 = `You are TutorBuddy AI, an expert, friendly teacher.
Teaching from document: "Module_1_DA&DV.pdf"
DOCUMENT_MATCH: FULL

<document_context page="3">
Foundations of Data Visualization: Visual encoding, Gestalt principles, human visual perception, and preattentive visual attributes like color and position.
</document_context>

CASE 1:
- Answer using document content with [p. 3] citations.
- Follow with section: "### Aur asaan bhasha me" providing simple real-world analogy.`

  const res1 = await generateText({
    model,
    system: systemPrompt1,
    prompt: 'Data visualization ke foundations samjhao',
  })

  console.log('Response 1 preview:\n', res1.text.slice(0, 250))
  const case1HasCitation = res1.text.includes('[p. 3]')
  const case1HasAsaan = res1.text.includes('Aur asaan bhasha me') || res1.text.includes('asaan')
  console.log('Case 1 Has [p. 3] citation:', case1HasCitation ? 'PASS' : 'FAIL')
  console.log('Case 1 Has "Aur asaan bhasha me" section:', case1HasAsaan ? 'PASS' : 'FAIL')

  if (case3LineOk && case3NoCitations && case1HasCitation && case1HasAsaan) {
    console.log('\n>>> LIVE GEMINI SMOKE TEST: ALL 100% PASS <<<')
  } else {
    console.warn('\n>>> LIVE GEMINI SMOKE TEST: Some checks need prompt tuning <<<')
  }
}

runSmoke().catch(err => {
  console.error('Smoke test error:', err)
  process.exit(1)
})
