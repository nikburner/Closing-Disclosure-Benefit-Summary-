function calculate(extracted) {
  const {
    loanAmount, cashToClose,
    sectionA, sectionB, sectionC, sectionE,
    hoInsuranceF, prepaidInterest,
    hoInsuranceG, mortgageInsurance, propertyTaxes, cityPropertyTax, aggregateAdjustment,
    lenderCredit,
    payoffAmount, principalReduction,
  } = extracted;

  // Part 1
  const sectionD = sectionA + sectionB + sectionC;
  const totalCostOfLoan = sectionD + sectionE;
  const benefits = totalCostOfLoan + lenderCredit;

  // Part 2
  const excessAmount = payoffAmount + principalReduction - loanAmount;
  const prepaidF = hoInsuranceF + prepaidInterest;
  const escrowsG = hoInsuranceG + mortgageInsurance + propertyTaxes + cityPropertyTax + aggregateAdjustment;
  const escrowsPlusPrepaid = escrowsG + prepaidF;
  const escrowsPrepaidExcess = escrowsPlusPrepaid + excessAmount;
  const benefitsEscrow = escrowsPrepaidExcess - cashToClose;

  return {
    part1: {
      sectionA,
      sectionB,
      sectionC,
      sectionD: Math.round(sectionD * 100) / 100,
      sectionE,
      totalCostOfLoan: Math.round(totalCostOfLoan * 100) / 100,
      lenderCredit,
      benefits: Math.round(benefits * 100) / 100,
    },
    part2: {
      loanAmount,
      payoffAmount,
      principalReduction,
      excessAmount: Math.round(excessAmount * 100) / 100,
      hoInsuranceF,
      prepaidInterest,
      prepaidF: Math.round(prepaidF * 100) / 100,
      hoInsuranceG,
      mortgageInsurance,
      propertyTaxes,
      cityPropertyTax,
      aggregateAdjustment,
      escrowsG: Math.round(escrowsG * 100) / 100,
      escrowsPlusPrepaid: Math.round(escrowsPlusPrepaid * 100) / 100,
      escrowsPrepaidExcess: Math.round(escrowsPrepaidExcess * 100) / 100,
      cashToClose,
      benefitsEscrow: Math.round(benefitsEscrow * 100) / 100,
    },
  };
}

module.exports = { calculate };
