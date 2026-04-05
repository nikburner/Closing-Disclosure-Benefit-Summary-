require('dotenv').config()

const API_KEY = process.env.GEMINI_API_KEY
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${API_KEY}`

async function extractViaGemini(pdfBuffer) {
  const base64PDF = pdfBuffer.toString('base64')

  const prompt = `You are a financial document extraction expert. Analyze this Closing Disclosure (CD) mortgage PDF and extract the following values.

RULES:
- Extract ONLY from the "At Closing" column under "Borrower-Paid", NOT "Before Closing" or "Seller-Paid"
- Lender Credits = negative number (e.g. -13482.00). If no Lender Credits line exists, return 0
- Aggregate Adjustment = preserve sign (usually negative). If missing, return 0
- Blank or missing fields = 0
- For Section A,B,C,E: use the section header total, not the sum of line items
- For Payoff Amount: sum ALL "Payoff to..." lines on the Payoffs and Payments page. Do NOT include "Principal Reduction to Consumer" in this sum
- For Cash to Close: use the value from the "Costs at Closing" section, NOT from the "Calculating Cash to Close" table
- All values should be plain numbers (no $ signs, no commas)

Return ONLY this JSON, no markdown, no explanation:
{
  "loanAmount": number,
  "cashToClose": number,
  "sectionA": number,
  "sectionB": number,
  "sectionC": number,
  "sectionE": number,
  "hoInsuranceF": number,
  "prepaidInterest": number,
  "hoInsuranceG": number,
  "mortgageInsurance": number,
  "propertyTaxes": number,
  "cityPropertyTax": number,
  "aggregateAdjustment": number,
  "lenderCredit": number,
  "payoffAmount": number,
  "principalReduction": number
}`

  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{
        parts: [
          { inline_data: { mime_type: 'application/pdf', data: base64PDF } },
          { text: prompt }
        ]
      }]
    })
  })

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`Gemini API error: ${res.status} ${err}`)
  }

  const data = await res.json()
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || ''
  const cleaned = text.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim()
  const parsed = JSON.parse(cleaned)

  return {
    loanAmount: parsed.loanAmount || 0,
    cashToClose: parsed.cashToClose || 0,
    sectionA: parsed.sectionA || 0,
    sectionB: parsed.sectionB || 0,
    sectionC: parsed.sectionC || 0,
    sectionE: parsed.sectionE || 0,
    hoInsuranceF: parsed.hoInsuranceF || 0,
    prepaidInterest: parsed.prepaidInterest || 0,
    hoInsuranceG: parsed.hoInsuranceG || 0,
    mortgageInsurance: parsed.mortgageInsurance || 0,
    propertyTaxes: parsed.propertyTaxes || 0,
    cityPropertyTax: parsed.cityPropertyTax || 0,
    aggregateAdjustment: parsed.aggregateAdjustment || 0,
    lenderCredit: parsed.lenderCredit || 0,
    payoffAmount: parsed.payoffAmount || 0,
    principalReduction: parsed.principalReduction || 0,
  }
}

module.exports = { extractViaGemini }
