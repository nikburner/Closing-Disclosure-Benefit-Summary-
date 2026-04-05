const path = require('path');
const pdfjsLib = require('pdfjs-dist/legacy/build/pdf.js');

const STANDARD_FONT_DATA_URL = path.join(__dirname, 'node_modules/pdfjs-dist/standard_fonts/');

function parseMoney(value) {
  if (!value || value === '' || value === '-') return 0.00;
  let str = String(value).trim();
  str = str.replace(/[\u2013\u2014]/g, '-');
  const isNegative = str.includes('-') || (str.startsWith('(') && str.endsWith(')'));
  const cleaned = str.replace(/[^0-9.]/g, '');
  const number = parseFloat(cleaned) || 0.00;
  return isNegative ? -number : number;
}

// Normalize curly quotes/dashes to standard ASCII
function norm(text) {
  return text
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2013\u2014]/g, '-');
}

// Extract ALL text items from ALL pages, tagged with page number
async function getAllItems(doc) {
  const allItems = [];
  const numPages = doc.numPages;
  for (let p = 1; p <= numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    content.items
      .filter(item => item.str.trim() !== '')
      .forEach(item => {
        allItems.push({
          text: norm(item.str.trim()),
          x: Math.round(item.transform[4]),
          y: Math.round(item.transform[5]),
          page: p,
        });
      });
  }
  return allItems;
}

// ---- SECTION BOUNDARY DETECTION ----
// Find the y,page position of a section header across all pages
function findSectionBoundary(items, label) {
  const match = items.find(item => item.text.includes(label));
  return match ? { y: match.y, page: match.page, x: match.x } : null;
}

// Get all items that fall within a section (between two section headers)
// Works across page boundaries
function getItemsInSection(items, startBoundary, endBoundary) {
  if (!startBoundary) return [];
  return items.filter(item => {
    // Same page as start, below or at the start header
    if (item.page === startBoundary.page && item.y <= startBoundary.y) {
      if (endBoundary && item.page === endBoundary.page && item.y <= endBoundary.y) {
        return false; // Past the end boundary on same page
      }
      return true;
    }
    // On a page after start
    if (item.page > startBoundary.page) {
      if (!endBoundary) return true;
      if (item.page < endBoundary.page) return true;
      if (item.page === endBoundary.page && item.y > endBoundary.y) return true;
      return false;
    }
    return false;
  });
}

// ---- COLUMN DETECTION ----
// Layer 1: Find Borrower-Paid "At Closing" column from header text
// Layer 2: If headers missing, infer column from section total positions
function findAtClosingColumn(items) {
  // Layer 1: Look for "At Closing" / "Before Closing" headers
  const allAtClosing = items.filter(item =>
    item.text === 'At Closing' || item.text === 'At Close' || item.text === 'Closing'
  );
  const allBeforeClosing = items.filter(item =>
    item.text === 'Before Closing' || item.text === 'Before Close'
  );

  if (allAtClosing.length > 0 && allBeforeClosing.length > 0) {
    const atClosing = allAtClosing[0];
    const beforeClosing = allBeforeClosing[0];
    return {
      min: atClosing.x - 30,
      max: beforeClosing.x - 10,
    };
  }

  // Layer 2: Infer from section header totals (A, B, C, E)
  // These totals always sit in the At Closing column
  const sectionHeaders = [
    'A. Origination Charges',
    'B. Services Borrower Did Not Shop For',
    'C. Services Borrower Did Shop For',
    'E. Taxes and Other Government Fees',
  ];

  const totalXPositions = [];
  for (const label of sectionHeaders) {
    const anchor = items.find(item => item.text.includes(label));
    if (!anchor) continue;
    const vals = items.filter(
      item =>
        item.page === anchor.page &&
        Math.abs(item.y - anchor.y) <= 5 &&
        item.x > anchor.x + 50 &&
        /\$/.test(item.text) && /\d/.test(item.text)
    );
    if (vals.length > 0) {
      // First dollar value to the right of the label = At Closing column
      totalXPositions.push(vals.sort((a, b) => a.x - b.x)[0].x);
    }
  }

  if (totalXPositions.length > 0) {
    const avgX = totalXPositions.reduce((a, b) => a + b, 0) / totalXPositions.length;
    return {
      min: avgX - 30,
      max: avgX + 50,
    };
  }

  // Hardcoded fallback (last resort — Gemini will catch this case anyway)
  return { min: 300, max: 400 };
}

// ---- VALUE EXTRACTION ----

// Find section header total in the At Closing column
function findSectionValue(items, sectionLabel, col) {
  const anchor = items.find(item => item.text.includes(sectionLabel));
  if (!anchor) return 0;

  const candidates = items.filter(
    item =>
      item.page === anchor.page &&
      Math.abs(item.y - anchor.y) <= 5 &&
      item.x >= col.min &&
      item.x <= col.max &&
      /\d/.test(item.text)
  );

  for (const c of candidates.sort((a, b) => a.x - b.x)) {
    if (/\d/.test(c.text)) return parseMoney(c.text);
  }
  return 0;
}

// Find sub-field value within section items
// Picks the RIGHTMOST monetary value on the anchor's row (total, not per-month)
function findSubFieldValue(sectionItems, label, col) {
  const matches = sectionItems.filter(item => item.text.includes(label));
  if (matches.length === 0) return 0;

  const anchor = matches[0];
  const candidates = sectionItems.filter(
    item =>
      item.page === anchor.page &&
      Math.abs(item.y - anchor.y) <= 5 &&
      item.x >= col.min &&
      item.x <= col.max + 30 &&
      /\d/.test(item.text) &&
      /[\d$.,]/.test(item.text)
  );

  if (candidates.length === 0) return 0;
  const sorted = candidates.sort((a, b) => b.x - a.x);
  return parseMoney(sorted[0].text);
}

// Find a single value near a label (for simple fields like Loan Amount, Cash to Close)
function findLabelValue(items, labelText) {
  const anchor = items.find(item => item.text === labelText);
  if (!anchor) return 0;

  const candidates = items.filter(
    item =>
      item.page === anchor.page &&
      Math.abs(item.y - anchor.y) <= 8 &&
      item.x > anchor.x + 10 &&
      /\$/.test(item.text) && /\d/.test(item.text)
  );

  if (candidates.length === 0) return 0;
  return parseMoney(candidates.sort((a, b) => a.x - b.x)[0].text);
}

// Sum all "Payoff to" / "Payment to" lines across all payoff section items
function sumPayoffLines(sectionItems) {
  let total = 0;
  for (const item of sectionItems) {
    if (item.text.includes('Payoff to') || item.text.includes('Payment to')) {
      const vals = sectionItems.filter(
        v =>
          v.page === item.page &&
          Math.abs(v.y - item.y) <= 15 &&
          v.x > 400 &&
          /\$/.test(v.text) && /\d/.test(v.text)
      );
      for (const v of vals.sort((a, b) => b.x - a.x)) {
        total += parseMoney(v.text);
        break;
      }
    }
  }
  return total;
}

// ---- MAIN EXTRACTION ----
async function extractFromPDF(pdfBuffer) {
  const data = new Uint8Array(pdfBuffer);
  const doc = await pdfjsLib.getDocument({ data, standardFontDataUrl: STANDARD_FONT_DATA_URL }).promise;
  const allItems = await getAllItems(doc);

  // --- LOAN TERMS SECTION (for Loan Amount) ---
  const loanAmount = findLabelValue(allItems, 'Loan Amount');

  // --- CASH TO CLOSE (from Costs at Closing section, NOT from Calculating Cash to Close) ---
  // Find in the "Costs at Closing" section which appears before "Calculating Cash to Close"
  let cashToClose = 0;
  const costsAtClosing = findSectionBoundary(allItems, 'Costs at Closing');
  const calcCashToClose = findSectionBoundary(allItems, 'Calculating Cash to Close');
  if (costsAtClosing) {
    const costsSection = getItemsInSection(allItems, costsAtClosing, calcCashToClose);
    const ctcInCosts = costsSection.find(item => item.text === 'Cash to Close');
    if (ctcInCosts) {
      const ctcCandidates = costsSection.filter(
        item =>
          item.page === ctcInCosts.page &&
          Math.abs(item.y - ctcInCosts.y) <= 8 &&
          item.x > ctcInCosts.x + 10 &&
          /\$/.test(item.text) && /\d/.test(item.text)
      );
      if (ctcCandidates.length > 0) {
        cashToClose = parseMoney(ctcCandidates.sort((a, b) => a.x - b.x)[0].text);
      }
    }
  }
  // Fallback: first "Cash to Close" found anywhere
  if (cashToClose === 0) {
    cashToClose = findLabelValue(allItems, 'Cash to Close');
  }

  // --- CLOSING COST DETAILS (may span multiple pages) ---
  const closingCostStart = findSectionBoundary(allItems, 'Closing Cost Details');
  const col = findAtClosingColumn(allItems);

  const sectionA = findSectionValue(allItems, 'A. Origination Charges', col);
  const sectionB = findSectionValue(allItems, 'B. Services Borrower Did Not Shop For', col);
  const sectionC = findSectionValue(allItems, 'C. Services Borrower Did Shop For', col);
  const sectionE = findSectionValue(allItems, 'E. Taxes and Other Government Fees', col);

  // Section F and G boundaries (by header text, not page number)
  const fBoundary = findSectionBoundary(allItems, 'F. Prepaids');
  const gBoundary = findSectionBoundary(allItems, 'G. Initial Escrow');
  const hBoundary = findSectionBoundary(allItems, 'H. Other');

  // Section F items (between F header and G header, may cross pages)
  const fItems = getItemsInSection(allItems, fBoundary, gBoundary);
  const hoInsuranceF = findSubFieldValue(fItems, 'Homeowner', col);
  const prepaidInterest = findSubFieldValue(fItems, 'Prepaid Interest', col);

  // Section G items (between G header and H header, may cross pages)
  const gItems = getItemsInSection(allItems, gBoundary, hBoundary);
  const hoInsuranceG = findSubFieldValue(gItems, 'Homeowner', col);
  const mortgageInsurance = findSubFieldValue(gItems, 'Mortgage Insurance', col);
  const propertyTaxes = findSubFieldValue(gItems, 'Property Taxes', col);
  const cityPropertyTax = findSubFieldValue(gItems, 'City Property Tax', col);

  // Aggregate Adjustment (within Section G)
  let aggregateAdjustment = 0;
  const aggAnchor = gItems.find(item => item.text.includes('Aggregate Adjustment'));
  if (aggAnchor) {
    const aggCandidates = gItems.filter(
      item =>
        item.page === aggAnchor.page &&
        Math.abs(item.y - aggAnchor.y) <= 5 &&
        item.x > aggAnchor.x + 50 &&
        /\d/.test(item.text)
    );
    if (aggCandidates.length > 0) {
      aggregateAdjustment = parseMoney(aggCandidates.sort((a, b) => a.x - b.x)[0].text);
    }
  }

  // Lender Credits (Section J area — search all items)
  let lenderCredit = 0;
  const lcAnchor = allItems.find(item => item.text === 'Lender Credits');
  if (lcAnchor) {
    const lcCandidates = allItems.filter(
      item =>
        item.page === lcAnchor.page &&
        Math.abs(item.y - lcAnchor.y) <= 5 &&
        item.x > lcAnchor.x + 50 &&
        /\d/.test(item.text)
    );
    if (lcCandidates.length > 0) {
      lenderCredit = parseMoney(lcCandidates.sort((a, b) => a.x - b.x)[0].text);
    }
  }

  // --- PAYOFFS AND PAYMENTS SECTION (may span pages) ---
  const payoffStart = findSectionBoundary(allItems, 'Payoffs and Payments');
  const payoffEnd = findSectionBoundary(allItems, 'Calculating Cash to Close');
  const payoffItems = getItemsInSection(allItems, payoffStart, payoffEnd);

  const payoffAmount = sumPayoffLines(payoffItems);

  // Principal Reduction (within payoff section)
  let principalReduction = 0;
  const prAnchor = payoffItems.find(item => item.text.includes('Principal Reduction'));
  if (prAnchor) {
    const prCandidates = payoffItems.filter(
      item =>
        item.page === prAnchor.page &&
        Math.abs(item.y - prAnchor.y) <= 15 &&
        item.x > 400 &&
        /\$/.test(item.text) && /\d/.test(item.text)
    );
    if (prCandidates.length > 0) {
      principalReduction = parseMoney(prCandidates.sort((a, b) => b.x - a.x)[0].text);
    }
  }

  return {
    loanAmount,
    cashToClose,
    sectionA,
    sectionB,
    sectionC,
    sectionE,
    hoInsuranceF,
    prepaidInterest,
    hoInsuranceG,
    mortgageInsurance,
    propertyTaxes,
    cityPropertyTax,
    aggregateAdjustment,
    lenderCredit,
    payoffAmount,
    principalReduction,
  };
}

module.exports = { extractFromPDF, parseMoney };
