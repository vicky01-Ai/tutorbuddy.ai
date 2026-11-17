/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs')
const path = require('path')
const JSZip = require('jszip')

const fixturesDir = path.join(__dirname, '../tests/fixtures')
if (!fs.existsSync(fixturesDir)) {
  fs.mkdirSync(fixturesDir, { recursive: true })
}

function createPdfBuffer(pagesText, extraPaddingBytes = 0) {
  let content = '%PDF-1.4\n'
  const offsets = []

  function addObj(str) {
    offsets.push(Buffer.byteLength(content, 'utf8'))
    content += str + '\n'
  }

  // Object 1: Catalog
  addObj('1 0 obj\n<</Type/Catalog/Pages 2 0 R>>\nendobj')

  // Object 2: Pages
  const kids = pagesText.map((_, i) => `${3 + i * 2} 0 R`).join(' ')
  addObj(`2 0 obj\n<</Type/Pages/Kids[${kids}]/Count ${pagesText.length}>>\nendobj`)

  // Create page objects and content objects
  pagesText.forEach((text, i) => {
    const pageObjNum = 3 + i * 2
    const contentObjNum = 4 + i * 2

    // Page
    addObj(
      `${pageObjNum} 0 obj\n<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents ${contentObjNum} 0 R/Resources<</Font<</F1 ${3 + pagesText.length * 2} 0 R>>>>>>\nendobj`
    )

    // Stream
    let streamText = `BT /F1 12 Tf 72 712 Td (${text.replace(/[()]/g, '')}) Tj ET`
    if (extraPaddingBytes > 0 && i === 0) {
      // Append padding comment in stream or metadata
      const padding = ' '.repeat(extraPaddingBytes)
      streamText += `\n% ${padding}`
    }
    const streamLen = Buffer.byteLength(streamText, 'utf8')
    addObj(`${contentObjNum} 0 obj\n<</Length ${streamLen}>>\nstream\n${streamText}\nendstream\nendobj`)
  })

  // Font object
  const fontObjNum = 3 + pagesText.length * 2
  addObj(`${fontObjNum} 0 obj\n<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>\nendobj`)

  // Xref
  const startXref = Buffer.byteLength(content, 'utf8')
  content += `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets) {
    content += String(offset).padStart(10, '0') + ' 00000 n \n'
  }
  content += `trailer\n<</Size ${offsets.length + 1}/Root 1 0 R>>\nstartxref\n${startXref}\n%%EOF`

  return Buffer.from(content, 'utf8')
}

// 1. Generate Module_1_DA&DV.pdf (3 pages of Data Analytics & Data Visualization)
const daDvPdf = createPdfBuffer([
  'Module 1: Introduction to Data Analytics & Data Visualization. Data analytics involves analyzing raw data to find trends and answer questions.',
  'Module 1 - Page 2: Key metrics include mean, median, variance, and standard deviation. Exploratory Data Analysis (EDA) reveals patterns.',
  'Module 1 - Page 3: Data Visualization best practices: choosing the right chart type, bar charts for categorical data, scatter plots for correlation.',
])
fs.writeFileSync(path.join(fixturesDir, 'Module_1_DA&DV.pdf'), daDvPdf)
console.log('Created Module_1_DA&DV.pdf (bytes:', daDvPdf.length, ')')

// 2. Generate Large_Study_Guide.pdf (~15MB within 20MB limit)
const largePdf = createPdfBuffer(
  [
    'Comprehensive Engineering & Biology Study Guide - Volume 1: Molecular Cell Biology and Quantum Mechanics.',
    'Comprehensive Study Guide - Volume 2: Organic Chemistry and Thermodynamics.',
  ],
  15 * 1024 * 1024 // 15MB padding
)
fs.writeFileSync(path.join(fixturesDir, 'Large_Study_Guide.pdf'), largePdf)
console.log('Created Large_Study_Guide.pdf (bytes:', largePdf.length, ')')

// 3. Generate Lecture_Notes.docx using JSZip
async function createDocx() {
  const zip = new JSZip()
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
  )
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
  )
  zip.file(
    'word/document.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Chapter 4: Operating Systems and Distributed Computing Architecture.</w:t></w:r></w:p><w:p><w:r><w:t>Virtual memory uses paging and segmentation to manage address spaces effectively.</w:t></w:r></w:p></w:body></w:document>'
  )
  const buffer = await zip.generateAsync({ type: 'nodebuffer' })
  fs.writeFileSync(path.join(fixturesDir, 'Lecture_Notes.docx'), buffer)
  console.log('Created Lecture_Notes.docx (bytes:', buffer.length, ')')
}

// 4. Generate Quick_Summary.txt
const txtContent =
  'Summary of Machine Learning Fundamentals:\n\nSupervised learning uses labeled training data to predict outcomes.\nUnsupervised learning discovers hidden patterns or clusters in unlabeled data.\nReinforcement learning trains agents via rewards and penalties.'
fs.writeFileSync(path.join(fixturesDir, 'Quick_Summary.txt'), Buffer.from(txtContent, 'utf8'))
console.log('Created Quick_Summary.txt')

createDocx()
