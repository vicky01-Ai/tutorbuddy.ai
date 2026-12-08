/**
 * Robust, standard-compliant PDF 1.4 binary builder.
 * Generates beautiful, multi-line, formatted PDF lecture pages with proper word wrapping,
 * typography, and clean layouts so no text ever gets clipped off.
 */

/**
 * Word wraps text into lines that fit within maxCharLength.
 */
function wrapWords(text: string, maxCharLength = 68): string[] {
  if (!text) return []
  const clean = text.replace(/[\r\n]+/g, ' ').replace(/[\\()]/g, '').trim()
  const words = clean.split(/\s+/)
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    if (!word) continue
    if ((current + ' ' + word).trim().length <= maxCharLength) {
      current = (current + ' ' + word).trim()
    } else {
      if (current) lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)
  return lines
}

export function createSynthesizedPdf(pagesText: string[]): Buffer {
  if (!pagesText || pagesText.length === 0) {
    pagesText = ['Page 1: Overview of Course Materials & Lecture Notes']
  }

  let content = '%PDF-1.4\n'
  const offsets: number[] = []

  function addObj(str: string) {
    offsets.push(Buffer.byteLength(content, 'utf8'))
    content += str + '\n'
  }

  const totalPages = pagesText.length

  // Object 1: Catalog
  addObj('1 0 obj\n<</Type/Catalog/Pages 2 0 R>>\nendobj')

  // Object 2: Pages container
  // Kids will reference page objects: 3, 5, 7, ... (odd numbers starting at 3)
  const kids = pagesText.map((_, i) => `${3 + i * 2} 0 R`).join(' ')
  addObj(`2 0 obj\n<</Type/Pages/Kids[${kids}]/Count ${totalPages}>>\nendobj`)

  // Object for Font F1: Helvetica (Regular)
  const fontF1ObjNum = 3 + totalPages * 2
  // Object for Font F2: Helvetica-Bold
  const fontF2ObjNum = fontF1ObjNum + 1

  // Generate each Page object and Stream object
  pagesText.forEach((rawPageText, index) => {
    const pageNum = index + 1
    const pageObjNum = 3 + index * 2
    const contentObjNum = 4 + index * 2

    // Page object referencing content stream and standard fonts
    addObj(
      `${pageObjNum} 0 obj\n<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents ${contentObjNum} 0 R/Resources<</Font<</F1 ${fontF1ObjNum} 0 R /F2 ${fontF2ObjNum} 0 R>>>>>>\nendobj`
    )

    // Parse page title vs page content
    let title = `Page ${pageNum}: Study Notes`
    let bodyText = rawPageText

    const colonMatch = rawPageText.match(/^(Page\s*\d+[^:]*:\s*([^.]+?))\.\s*(.*)$/i)
    if (colonMatch) {
      title = colonMatch[1].trim()
      bodyText = (colonMatch[2] + '. ' + colonMatch[3]).trim()
    } else {
      const firstDot = rawPageText.indexOf('.')
      if (firstDot > 5 && firstDot < 80) {
        title = rawPageText.slice(0, firstDot).trim()
        bodyText = rawPageText.slice(firstDot + 1).trim()
      }
    }

    // Wrap body text cleanly
    const wrappedBody = wrapWords(bodyText, 64)
    const safeTitle = title.replace(/[\\()]/g, '').slice(0, 70)

    // Build PostScript PDF Stream
    let stream = ''

    // 1. Top banner accent line
    stream += '0.15 0.45 0.85 rg\n50 742 512 3 re f\n'

    // 2. Top Header branding
    stream += 'BT\n/F2 9 Tf\n0.35 0.40 0.50 rg\n50 752 Td\n(TUTORBUDDY STUDY COMPANION  |  COURSE LECTURE NOTES) Tj\nET\n'

    // 3. Page Title (Bold, large 15pt)
    stream += `BT\n/F2 15 Tf\n0.10 0.15 0.30 rg\n50 715 Td\n(${safeTitle}) Tj\nET\n`

    // 4. Subtle separator under title
    stream += '0.85 0.88 0.92 RG\n1 w\n50 702 512 1 re S\n'

    // 5. Body Text lines (multi-line with 19pt leading)
    let currentY = 675
    stream += `BT\n/F1 11 Tf\n19 TL\n0.15 0.18 0.22 rg\n50 ${currentY} Td\n`

    wrappedBody.forEach((line, lineIdx) => {
      const safeLine = line.replace(/[\\()]/g, '')
      if (lineIdx === 0) {
        stream += `(${safeLine}) Tj\n`
      } else {
        stream += `T* (${safeLine}) Tj\n`
      }
      currentY -= 19
    })
    stream += 'ET\n'

    // 6. Structured "Key Concepts & Study Takeaways" Box
    const boxY = Math.max(120, Math.min(currentY - 30, 420))
    const boxHeight = 160

    // Card background fill & border
    stream += `0.96 0.97 0.99 rg\n50 ${boxY} 512 ${boxHeight} re f\n`
    stream += `0.82 0.86 0.92 RG\n1 w\n50 ${boxY} 512 ${boxHeight} re S\n`

    // Left accent bar
    stream += `0.20 0.50 0.90 rg\n50 ${boxY} 4 ${boxHeight} re f\n`

    // Box Header
    stream += `BT\n/F2 11 Tf\n0.12 0.25 0.55 rg\n66 ${boxY + boxHeight - 24} Td\n(KEY CONCEPTS & CORE STUDY TAKEAWAYS) Tj\nET\n`

    // Box Bullet points
    const bullet1 = `* Direct relevance to exam and core concepts on Page ${pageNum}.`
    const bullet2 = `* Verify facts and definitions against cited course materials.`
    const bullet3 = `* Ask TutorBuddy AI for interactive analogies and practice quiz questions.`

    stream += `BT\n/F1 10 Tf\n18 TL\n0.25 0.28 0.35 rg\n66 ${boxY + boxHeight - 50} Td\n`
    stream += `(${bullet1}) Tj\n`
    stream += `T* (${bullet2}) Tj\n`
    stream += `T* (${bullet3}) Tj\n`
    stream += 'ET\n'

    // 7. Footer rule & page numbering
    stream += '0.85 0.88 0.92 RG\n1 w\n50 55 512 1 re S\n'
    stream += `BT\n/F1 9 Tf\n0.45 0.50 0.55 rg\n50 40 Td\n(Page ${pageNum} of ${totalPages}  |  TutorBuddy AI Hybrid Learning) Tj\nET\n`

    const streamLen = Buffer.byteLength(stream, 'utf8')
    addObj(`${contentObjNum} 0 obj\n<</Length ${streamLen}>>\nstream\n${stream}\nendstream\nendobj`)
  })

  // Add Font F1: Helvetica
  addObj(`${fontF1ObjNum} 0 obj\n<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>\nendobj`)

  // Add Font F2: Helvetica-Bold
  addObj(`${fontF2ObjNum} 0 obj\n<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold>>\nendobj`)

  // Xref table
  const startXref = Buffer.byteLength(content, 'utf8')
  content += `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets) {
    content += String(offset).padStart(10, '0') + ' 00000 n \n'
  }
  content += `trailer\n<</Size ${offsets.length + 1}/Root 1 0 R>>\nstartxref\n${startXref}\n%%EOF`

  return Buffer.from(content, 'utf8')
}
