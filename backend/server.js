require('dotenv').config()
const express = require('express')
const multer = require('multer')
const cors = require('cors')
const { extractFromPDF } = require('./extract')
const { extractViaGemini } = require('./extractViaGemini')
const { crossValidate, flattenValidated } = require('./crossValidate')
const { calculate } = require('./calculate')

const app = express()
const PORT = 3001

app.use(cors())

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') cb(null, true)
    else cb(new Error('Only PDF files allowed'))
  },
})

app.post('/api/extract', upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No PDF uploaded' })

    const aiEnabled = process.env.ENABLE_AI === 'true'

    // Layer 1: pdfjs-dist extraction (always runs)
    let pdfExtracted = null
    try {
      pdfExtracted = await extractFromPDF(req.file.buffer)
      console.log('pdfjs extraction: OK')
    } catch (err) {
      console.warn('pdfjs extraction failed:', err.message)
    }

    // Layer 2: Gemini AI (only if ENABLE_AI=true in .env)
    let geminiExtracted = null
    if (aiEnabled && process.env.GEMINI_API_KEY) {
      try {
        geminiExtracted = await extractViaGemini(req.file.buffer)
        console.log('Gemini extraction: OK')
      } catch (err) {
        console.warn('Gemini extraction failed:', err.message)
        // Gemini failed — continue with pdfjs only
      }
    }

    if (!pdfExtracted && !geminiExtracted) {
      return res.status(500).json({ error: 'Extraction failed' })
    }

    let finalValues, confidence

    if (pdfExtracted && geminiExtracted) {
      const validated = crossValidate(pdfExtracted, geminiExtracted)
      finalValues = flattenValidated(validated)
      confidence = validated
      console.log('Cross-validation: overall', validated.overallConfidence)
    } else if (pdfExtracted) {
      finalValues = pdfExtracted
      confidence = null
    } else {
      finalValues = geminiExtracted
      confidence = null
    }

    const result = calculate(finalValues)
    result.confidence = confidence
    result.extractionMethod = pdfExtracted && geminiExtracted
      ? 'cross_validated'
      : pdfExtracted
      ? 'pdfjs_only'
      : 'gemini_only'

    res.json(result)
  } catch (err) {
    console.error('Extraction error:', err)
    res.status(500).json({ error: err.message })
  }
})

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`)
  console.log(`AI cross-validation: ${process.env.ENABLE_AI === 'true' ? 'ENABLED' : 'DISABLED'}`)
})
