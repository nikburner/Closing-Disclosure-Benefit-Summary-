# Closing Disclosure — Benefit Summary

Extracts values from a Closing Disclosure (CD) mortgage PDF and computes two benefit summaries — one from loan costs, one from escrows and payoff.

## Run It

**Requires:** Node.js v20+

```bash
# Terminal 1
cd backend && npm install && node server.js

# Terminal 2
cd frontend && npm install && npm run dev
```

Open **http://localhost:5173**, upload a CD PDF, and view the results.

## How Extraction Works

The tool reads every text item in the PDF along with its x,y position. It then:

1. **Finds the correct column** — locates the "At Closing" header to determine which column to read from (not "Before Closing" or "Seller-Paid")
2. **Uses section headers as boundaries** — e.g. everything between "F. Prepaids" and "G. Initial Escrow" belongs to Section F. This works even if sections span multiple pages.
3. **Extracts values by anchor matching** — finds a label like "Origination Charges", looks right on the same row, grabs the dollar value in the correct column

No values are hardcoded. The extraction adapts to the PDF's layout dynamically.

## Calculations

**Part 1 — Savings Depicted by Cost**

| Field | How |
|-------|-----|
| Origination Charges (A) | Extracted from "At Closing" column |
| Services Borrower Did Not Shop For (B) | Extracted from "At Closing" column |
| Services Borrower Did Shop For (C) | Extracted from "At Closing" column |
| Total Loan Costs (D) | A + B + C |
| Taxes & Gov. Fees (E) | Extracted from "At Closing" column |
| Total Cost of Loan | D + E |
| Lenders Credit | Extracted from Section J (negative value) |
| **Benefits (Cost)** | **Total Cost of Loan + Lenders Credit** |

**Part 2 — Savings Depicted by Escrows & Payoff**

| Field | How |
|-------|-----|
| Loan Amount | Extracted from Loan Terms section |
| Payoff Amount | Sum of ALL "Payoff to..." lines |
| Principal Reduction | Separate "Principal Reduction to Consumer" line |
| Excess Amount over Payoff | Payoff + Principal Reduction − Loan Amount |
| Prepaid (F) | Homeowners Insurance + Prepaid Interest |
| Escrows (G) | Homeowners Insurance + Mortgage Ins + Property Taxes + City Tax + Aggregate Adjustment |
| Escrows + Prepaid + Excess | Section G + Section F + Excess Amount |
| Cash to Close | Extracted from Costs at Closing section |
| **Benefits (Escrow)** | **(Escrows + Prepaid + Excess) − Cash to Close** |

## Handling Negatives

Lenders Credit and Aggregate Adjustment are typically negative. The `parseMoney` function handles all formats:

```
-$13,482.00  →  -13482.00     minus sign prefix
($1,078.29)  →  -1078.29      parentheses notation
– 0.01       →  -0.01         en-dash (Unicode)
blank / ""   →  0.00          missing value defaults to zero
```

All output: `$` + commas + 2 decimal places.

## Assumptions

- Section headers follow the standard CFPB Closing Disclosure format
- Values are extracted from the "At Closing" column only
- Missing or blank fields default to $0.00
- Multiple "Payoff to..." lines are summed; "Principal Reduction to Consumer" is excluded from that sum

## AI Integration

The backend includes an optional AI cross-validation layer using Google Gemini (gemini-2.5-flash). When enabled via `ENABLE_AI=true` in `backend/.env`, it:

- Sends the PDF to Gemini for independent extraction
- Compares Gemini's values against the primary extraction
- Assigns per-field confidence scores (High / Medium / Low)
- Flags mismatches for manual review

This is disabled by default. The primary extraction handles standard CD formats accurately without AI.

## Tech Stack

| | |
|-|-|
| Frontend | React, Tailwind CSS |
| Backend | Node.js, Express |
| PDF Extraction | pdfjs-dist — spatial x,y coordinate matching |
| AI Layer | Google Gemini API (optional) |
| PDF Export | jsPDF |

## Project Structure

```
backend/
  server.js             — Express server, file upload endpoint
  extract.js            — Anchor-based spatial PDF extraction
  calculate.js          — Part 1 + Part 2 benefit formulas
  extractViaGemini.js   — Gemini AI extraction (optional)
  crossValidate.js      — Cross-validation + confidence scoring
frontend/
  src/
    App.jsx             — Upload or results view
    UploadPage.jsx      — Drag-and-drop PDF upload
    BenefitSummary.jsx  — Results display, editing, PDF export
```
