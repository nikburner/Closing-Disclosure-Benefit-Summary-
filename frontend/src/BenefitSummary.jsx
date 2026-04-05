import { useState, useCallback } from 'react'
import jsPDF from 'jspdf'

// Map from display field keys to raw extracted field keys (for confidence lookup)
const FIELD_MAP = {
  sectionA: 'sectionA',
  sectionB: 'sectionB',
  sectionC: 'sectionC',
  sectionE: 'sectionE',
  lenderCredit: 'lenderCredit',
  loanAmount: 'loanAmount',
  payoffAmount: 'payoffAmount',
  principalReduction: 'principalReduction',
  hoInsuranceF: 'hoInsuranceF',
  prepaidInterest: 'prepaidInterest',
  hoInsuranceG: 'hoInsuranceG',
  mortgageInsurance: 'mortgageInsurance',
  propertyTaxes: 'propertyTaxes',
  cityPropertyTax: 'cityPropertyTax',
  aggregateAdjustment: 'aggregateAdjustment',
  cashToClose: 'cashToClose',
}

export default function BenefitSummary({ data, onReset }) {
  // Editable raw values for live recalculation
  const [overrides, setOverrides] = useState({})
  const [editingField, setEditingField] = useState(null)

  const confidence = data?.confidence?.fields || null
  const method = data?.extractionMethod || 'pdfjs_only'

  // Get effective value (override or original)
  const getVal = useCallback((part, key) => {
    const overrideKey = `${part}.${key}`
    if (overrides[overrideKey] !== undefined) return overrides[overrideKey]
    return data?.[part]?.[key] || 0
  }, [data, overrides])

  // Recalculated Part 1
  const sA = getVal('part1', 'sectionA')
  const sB = getVal('part1', 'sectionB')
  const sC = getVal('part1', 'sectionC')
  const sD = sA + sB + sC
  const sE = getVal('part1', 'sectionE')
  const totalCost = sD + sE
  const lenderCredit = getVal('part1', 'lenderCredit')
  const benefits = Math.round((totalCost + lenderCredit) * 100) / 100

  // Recalculated Part 2
  const loanAmount = getVal('part2', 'loanAmount')
  const payoffAmount = getVal('part2', 'payoffAmount')
  const principalReduction = getVal('part2', 'principalReduction')
  const excessAmount = Math.round((payoffAmount + principalReduction - loanAmount) * 100) / 100
  const hoInsF = getVal('part2', 'hoInsuranceF')
  const prepaidInt = getVal('part2', 'prepaidInterest')
  const prepaidF = Math.round((hoInsF + prepaidInt) * 100) / 100
  const hoInsG = getVal('part2', 'hoInsuranceG')
  const mortIns = getVal('part2', 'mortgageInsurance')
  const propTax = getVal('part2', 'propertyTaxes')
  const cityTax = getVal('part2', 'cityPropertyTax')
  const aggAdj = getVal('part2', 'aggregateAdjustment')
  const escrowsG = Math.round((hoInsG + mortIns + propTax + cityTax + aggAdj) * 100) / 100
  const escPrepaid = Math.round((escrowsG + prepaidF) * 100) / 100
  const escPrepaidExcess = Math.round((escPrepaid + excessAmount) * 100) / 100
  const cashToClose = getVal('part2', 'cashToClose')
  const benefitsEscrow = Math.round((escPrepaidExcess - cashToClose) * 100) / 100

  const fmt = (v) => {
    const num = typeof v === 'number' ? v : parseFloat(v) || 0
    const abs = Math.abs(num).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    return num < 0 ? `-$${abs}` : `$${abs}`
  }

  const benefitFmt = (v) => {
    const num = typeof v === 'number' ? v : parseFloat(v) || 0
    const abs = Math.abs(num).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    return num < 0 ? `-$${abs}` : `$${abs}`
  }

  const getConfidence = (fieldKey) => {
    if (!confidence || !confidence[fieldKey]) return null
    return confidence[fieldKey].confidence
  }

  const ConfidenceBadge = ({ fieldKey }) => {
    const level = getConfidence(fieldKey)
    if (!level) return null
    const styles = {
      high: 'bg-emerald-100 text-emerald-700',
      medium: 'bg-amber-100 text-amber-700',
      low: 'bg-red-100 text-red-700',
    }
    return (
      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${styles[level] || ''}`}>
        {level.toUpperCase()}
      </span>
    )
  }

  const handleEdit = (part, key, currentValue) => {
    const editKey = `${part}.${key}`
    setEditingField(editKey)
    // Set current value as override so input shows it
    if (overrides[editKey] === undefined) {
      setOverrides(prev => ({ ...prev, [editKey]: currentValue }))
    }
  }

  const handleEditChange = (editKey, rawValue) => {
    const cleaned = rawValue.replace(/[^0-9.\-]/g, '')
    const num = parseFloat(cleaned)
    setOverrides(prev => ({ ...prev, [editKey]: isNaN(num) ? 0 : num }))
  }

  const handleEditDone = () => {
    setEditingField(null)
  }

  const isEditable = (fieldKey) => {
    const level = getConfidence(fieldKey)
    return level === 'low' || level === 'medium'
  }

  const Row = ({ label, value, bold, sub, negative, fieldKey, part, rawKey }) => {
    const num = typeof value === 'number' ? value : parseFloat(value) || 0
    const isNeg = num < 0
    const editKey = part && rawKey ? `${part}.${rawKey}` : null
    const editing = editKey && editingField === editKey
    const editable = fieldKey && isEditable(fieldKey)
    const wasOverridden = editKey && overrides[editKey] !== undefined

    let valueColor = 'text-slate-800'
    if (negative || isNeg) valueColor = 'text-red-500'
    else if (bold) valueColor = 'text-slate-900'

    return (
      <div
        className={`data-row flex justify-between items-center py-3 px-5 ${
          bold ? 'bg-slate-50/60' : ''
        } ${sub ? 'pl-9' : ''} ${editable && !editing ? 'cursor-pointer' : ''}`}
        onClick={() => editable && !editing && handleEdit(part, rawKey, value)}
      >
        <span className={`${bold ? 'font-semibold text-slate-800' : 'text-slate-600'} text-sm flex items-center gap-2`}>
          {label}
          {fieldKey && <ConfidenceBadge fieldKey={fieldKey} />}
          {wasOverridden && !editing && (
            <span className="text-[10px] text-blue-500 font-medium">EDITED</span>
          )}
        </span>
        {editing ? (
          <input
            type="text"
            autoFocus
            className="w-32 text-right text-sm font-num font-semibold border border-blue-300 rounded px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-blue-200"
            defaultValue={value}
            onBlur={(e) => { handleEditChange(editKey, e.target.value); handleEditDone() }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { handleEditChange(editKey, e.target.value); handleEditDone() }
              if (e.key === 'Escape') handleEditDone()
            }}
          />
        ) : (
          <span className={`font-num font-semibold text-sm ${valueColor}`}>
            {fmt(value)}
          </span>
        )}
      </div>
    )
  }

  const SectionHeader = ({ label, icon }) => (
    <div className="flex items-center gap-2.5 py-2.5 px-5 bg-blue-50/50">
      <div className="w-0.5 h-4 bg-blue-500 rounded-full" />
      <span className="text-blue-600 text-xs font-bold uppercase tracking-widest">{icon} {label}</span>
    </div>
  )

  const BenefitRow = ({ label, value }) => {
    const num = typeof value === 'number' ? value : parseFloat(value) || 0
    const isNeg = num < 0
    const bgColor = isNeg ? 'bg-red-50/60' : 'bg-emerald-50/60'
    const labelColor = isNeg ? 'text-red-700' : 'text-emerald-700'
    const valueColor = isNeg ? 'text-red-600' : 'text-emerald-600'
    const iconColor = isNeg ? 'text-red-500' : 'text-emerald-500'

    return (
      <div className={`${bgColor} px-5 py-4 flex justify-between items-center`}>
        <span className={`font-bold ${labelColor} text-sm flex items-center gap-2`}>
          {isNeg ? (
            <svg className={`w-5 h-5 ${iconColor}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
            </svg>
          ) : (
            <svg className={`w-5 h-5 ${iconColor}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          )}
          {label}
        </span>
        <span className={`font-bold ${valueColor} font-num text-base`}>
          {benefitFmt(value)}
        </span>
      </div>
    )
  }

  const MethodBadge = () => {
    const labels = {
      cross_validated: { text: 'Cross-Validated', style: 'bg-emerald-100 text-emerald-700' },
      pdfjs_only: { text: 'PDF Extraction', style: 'bg-blue-100 text-blue-700' },
      gemini_only: { text: 'AI Extraction', style: 'bg-purple-100 text-purple-700' },
    }
    const info = labels[method] || labels.pdfjs_only
    return (
      <span className={`text-xs font-semibold px-3 py-1 rounded-full ${info.style}`}>
        {info.text}
      </span>
    )
  }

  const exportPDF = () => {
    const doc = new jsPDF()
    const pageW = doc.internal.pageSize.getWidth()
    let y = 20

    doc.setFontSize(18)
    doc.setTextColor(37, 99, 235)
    doc.text('Closing Disclosure', 14, y)
    doc.setTextColor(100, 116, 139)
    doc.setFontSize(11)
    doc.text('Benefit Summary', 14, y + 7)
    y += 20

    const addRow = (label, value, isBold) => {
      doc.setFontSize(10)
      doc.setTextColor(isBold ? 30 : 100, isBold ? 41 : 116, isBold ? 59 : 139)
      doc.setFont('helvetica', isBold ? 'bold' : 'normal')
      doc.text(label, 16, y)
      doc.text(fmt(value), pageW - 16, y, { align: 'right' })
      y += 6
    }

    const addHeader = (text) => {
      doc.setFontSize(10)
      doc.setTextColor(37, 99, 235)
      doc.setFont('helvetica', 'bold')
      doc.text(text, 14, y)
      y += 7
    }

    // Part 1
    doc.setFontSize(13)
    doc.setTextColor(30, 41, 59)
    doc.setFont('helvetica', 'bold')
    doc.text('Part 1 — Savings Depicted by Cost', 14, y)
    y += 10
    addHeader('LOAN COST')
    addRow('Origination Charges', sA)
    addRow('Services You Cannot Shop For', sB)
    addRow('Services You Can Shop For', sC)
    addRow('Total Loan Costs (Sum)', sD, true)
    addRow('Taxes & Gov. Fees', sE)
    addRow('Total Cost of Loan', totalCost, true)
    addRow('Lenders Credit', lenderCredit)
    addRow('Benefits (Cost)', benefits, true)
    y += 8

    // Part 2
    doc.setFontSize(13)
    doc.setTextColor(30, 41, 59)
    doc.setFont('helvetica', 'bold')
    doc.text('Part 2 — Savings Depicted by Escrows & Payoff', 14, y)
    y += 10
    addRow('Loan Amount', loanAmount)
    addRow('Payoff Amount', payoffAmount)
    addRow('Principal Reduction', principalReduction)
    addRow('Excess Amount over Payoff', excessAmount, true)
    y += 3
    addHeader('PREPAID (SECTION F)')
    addRow('Home Owners Insurance', hoInsF)
    addRow('Prepaid Interest', prepaidInt)
    addRow('Prepaid (Section F)', prepaidF, true)
    y += 3
    addHeader('ESCROWS (SECTION G)')
    addRow("01 Homeowner's Insurance", hoInsG)
    addRow('02 Mortgage Insurance per month', mortIns)
    addRow('03 Property Taxes', propTax)
    addRow('04 City Property Tax', cityTax)
    addRow('Aggregate Adjustment', aggAdj)
    addRow('Escrows (Section G)', escrowsG, true)
    y += 3
    addRow('Escrows + Prepaid', escPrepaid, true)
    addRow('Escrows + Prepaid + Excess Payoff', escPrepaidExcess, true)
    addRow('Cash to Close', cashToClose)
    addRow('Benefits (Escrow)', benefitsEscrow, true)

    doc.save('cd-benefit-summary.pdf')
  }

  return (
    <div className="min-h-screen bg-[#F8F9FC] dot-pattern relative">
      <div className="h-1 bg-blue-500 w-full fixed top-0 left-0 z-50" />

      <div className="max-w-6xl mx-auto py-12 px-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-8 animate-fade-up">
          <div className="flex items-center gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
                <span className="text-blue-600">Closing</span>{' '}
                <span className="text-blue-500">Disclosure</span>
              </h1>
              <p className="text-sm text-slate-400 mt-0.5 font-light">Benefit Summary</p>
            </div>
            <MethodBadge />
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={exportPDF}
              className="px-5 py-2.5 text-sm font-medium bg-blue-500 text-white rounded-full hover:bg-blue-600 transition-all duration-200 shadow-sm"
            >
              <span className="flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                </svg>
                Export PDF
              </span>
            </button>
            <button
              onClick={onReset}
              className="px-5 py-2.5 text-sm font-medium bg-white border border-blue-200 text-blue-600 rounded-full hover:bg-blue-50 hover:border-blue-300 transition-all duration-200 shadow-sm"
            >
              <span className="flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                </svg>
                Upload New
              </span>
            </button>
          </div>
        </div>

        {/* Info bar when cross-validated */}
        {confidence && (
          <div className="mb-6 glass-card px-5 py-3 flex items-center gap-3 text-sm animate-fade-up">
            <svg className="w-5 h-5 text-blue-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z" />
            </svg>
            <span className="text-slate-600">
              Values cross-validated between PDF extraction and AI. Fields with
              <span className="inline-block mx-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">MEDIUM</span>
              or
              <span className="inline-block mx-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-700">LOW</span>
              confidence are editable — click to correct.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Part 1 */}
          <div className="glass-card overflow-hidden animate-fade-up-delay-1">
            <div className="p-5 border-b border-white/60">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-500/10 flex items-center justify-center">
                  <svg className="w-5 h-5 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-800">Part 1 — Savings Depicted by Cost</h2>
                  <p className="text-xs text-slate-400 mt-0.5">How Benefits are received</p>
                </div>
              </div>
            </div>
            <div className="divide-y divide-slate-100/60">
              <SectionHeader label="Loan Cost" icon="$" />
              <Row label="Origination Charges" value={sA} fieldKey="sectionA" part="part1" rawKey="sectionA" />
              <Row label="Services You Cannot Shop For" value={sB} fieldKey="sectionB" part="part1" rawKey="sectionB" />
              <Row label="Services You Can Shop For" value={sC} fieldKey="sectionC" part="part1" rawKey="sectionC" />
              <Row label="Total Loan Costs (Sum)" value={sD} bold />
              <Row label="Taxes & Gov. Fees" value={sE} fieldKey="sectionE" part="part1" rawKey="sectionE" />
              <Row label="Total Cost of Loan" value={totalCost} bold />
              <Row label="Lenders Credit" value={lenderCredit} negative fieldKey="lenderCredit" part="part1" rawKey="lenderCredit" />
              <BenefitRow label="Benefits (Cost)" value={benefits} />
            </div>
          </div>

          {/* Part 2 */}
          <div className="glass-card overflow-hidden animate-fade-up-delay-2">
            <div className="p-5 border-b border-white/60">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-500/10 flex items-center justify-center">
                  <svg className="w-5 h-5 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 0h.008v.008h-.008V7.5z" />
                  </svg>
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-800">Part 2 — Savings Depicted by Escrows & Payoff</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Escrow & Payoff breakdown</p>
                </div>
              </div>
            </div>
            <div className="divide-y divide-slate-100/60">
              <Row label="Loan Amount" value={loanAmount} fieldKey="loanAmount" part="part2" rawKey="loanAmount" />
              <Row label="Payoff Amount (Summed)" value={payoffAmount} fieldKey="payoffAmount" part="part2" rawKey="payoffAmount" />
              <Row label="Principal Reduction" value={principalReduction} fieldKey="principalReduction" part="part2" rawKey="principalReduction" />
              <Row label="Excess Amount over Payoff" value={excessAmount} bold />

              <SectionHeader label="Prepaid (Section F)" icon="&#x1F4B3;" />
              <Row label="Home Owners Insurance" value={hoInsF} sub fieldKey="hoInsuranceF" part="part2" rawKey="hoInsuranceF" />
              <Row label="Prepaid Interest" value={prepaidInt} sub fieldKey="prepaidInterest" part="part2" rawKey="prepaidInterest" />
              <Row label="Prepaid (Section F)" value={prepaidF} bold />

              <SectionHeader label="Escrows (Section G)" icon="&#x1F6E1;" />
              <Row label="01 Homeowner's Insurance" value={hoInsG} sub fieldKey="hoInsuranceG" part="part2" rawKey="hoInsuranceG" />
              <Row label="02 Mortgage Insurance per month" value={mortIns} sub fieldKey="mortgageInsurance" part="part2" rawKey="mortgageInsurance" />
              <Row label="03 Property Taxes" value={propTax} sub fieldKey="propertyTaxes" part="part2" rawKey="propertyTaxes" />
              <Row label="04 City Property Tax" value={cityTax} sub fieldKey="cityPropertyTax" part="part2" rawKey="cityPropertyTax" />
              <Row label="Aggregate Adjustment" value={aggAdj} sub negative fieldKey="aggregateAdjustment" part="part2" rawKey="aggregateAdjustment" />
              <Row label="Escrows (Section G)" value={escrowsG} bold />

              <Row label="Escrows + Prepaid" value={escPrepaid} bold />
              <Row label="Escrows + Prepaid + Excess Payoff" value={escPrepaidExcess} bold />
              <Row label="Cash to Close" value={cashToClose} fieldKey="cashToClose" part="part2" rawKey="cashToClose" />
              <BenefitRow label="Benefits (Escrow)" value={benefitsEscrow} />
            </div>
          </div>
        </div>

        <div className="text-center mt-8 text-xs text-slate-400">
          Values extracted from Closing Disclosure document
        </div>
      </div>
    </div>
  )
}
