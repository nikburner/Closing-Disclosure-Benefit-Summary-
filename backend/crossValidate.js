const TOLERANCE = 0.02 // allow 2 cent rounding difference

function compareValues(pdfVal, geminiVal) {
  if (pdfVal === 0 && geminiVal === 0) return 'high'
  if (Math.abs(pdfVal - geminiVal) <= TOLERANCE) return 'high'
  // One source has a value, other doesn't
  if (pdfVal !== 0 && geminiVal === 0) return 'medium'
  if (pdfVal === 0 && geminiVal !== 0) return 'medium'
  // Both have values but they disagree
  return 'low'
}

function crossValidate(pdfExtracted, geminiExtracted) {
  const fields = [
    'loanAmount', 'cashToClose',
    'sectionA', 'sectionB', 'sectionC', 'sectionE',
    'hoInsuranceF', 'prepaidInterest',
    'hoInsuranceG', 'mortgageInsurance', 'propertyTaxes',
    'cityPropertyTax', 'aggregateAdjustment',
    'lenderCredit', 'payoffAmount', 'principalReduction',
  ]

  const result = {}
  let hasLowConfidence = false

  for (const field of fields) {
    const pdfVal = pdfExtracted[field] || 0
    const geminiVal = geminiExtracted ? (geminiExtracted[field] || 0) : null

    let confidence, value, source

    if (geminiVal === null) {
      // Gemini not available — pdfjs only
      confidence = pdfVal !== 0 ? 'medium' : 'high'
      value = pdfVal
      source = 'pdfjs'
    } else {
      confidence = compareValues(pdfVal, geminiVal)
      if (confidence === 'high') {
        value = pdfVal
        source = 'both_agree'
      } else if (confidence === 'medium') {
        // Prefer whichever has a non-zero value
        value = pdfVal !== 0 ? pdfVal : geminiVal
        source = pdfVal !== 0 ? 'pdfjs' : 'gemini'
      } else {
        // Low confidence — prefer pdfjs (more reliable for structured CDs)
        // Only use Gemini if pdfjs returned 0
        value = pdfVal !== 0 ? pdfVal : geminiVal
        source = pdfVal !== 0 ? 'pdfjs_preferred' : 'gemini_fallback'
        hasLowConfidence = true
      }
    }

    result[field] = { value, confidence, source }
  }

  // Math validation: D should equal A + B + C
  const computedD = (result.sectionA.value + result.sectionB.value + result.sectionC.value)
  const extractedD = pdfExtracted.sectionA + pdfExtracted.sectionB + pdfExtracted.sectionC
  if (Math.abs(computedD - extractedD) > TOLERANCE) {
    // Flag sections as needing review
    result.sectionA.confidence = 'low'
    result.sectionB.confidence = 'low'
    result.sectionC.confidence = 'low'
  }

  return {
    fields: result,
    overallConfidence: hasLowConfidence ? 'low' : 'high',
  }
}

// Flatten validated result back to plain values for calculate()
function flattenValidated(validated) {
  const out = {}
  for (const [key, entry] of Object.entries(validated.fields)) {
    out[key] = entry.value
  }
  return out
}

module.exports = { crossValidate, flattenValidated }
