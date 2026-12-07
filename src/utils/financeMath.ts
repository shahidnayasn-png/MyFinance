import { Loan } from '@/types/finance';

export function calculateEMI(
  principal: number,
  annualInterestRate: number,
  tenureMonths: number
): number {
  if (principal <= 0 || tenureMonths <= 0) return 0;
  const monthlyRate = annualInterestRate / 12 / 100;
  if (monthlyRate === 0) {
    return Math.round((principal / tenureMonths) * 100) / 100;
  }
  const factor = Math.pow(1 + monthlyRate, tenureMonths);
  const emi = (principal * monthlyRate * factor) / (factor - 1);
  return Math.round(emi * 100) / 100;
}

export function calculateEmiSplit(
  remainingPrincipal: number,
  annualInterestRate: number,
  emiAmount: number
): { principalPart: number; interestPart: number; newRemaining: number } {
  const monthlyRate = annualInterestRate / 12 / 100;
  const interestPart = Math.round(remainingPrincipal * monthlyRate * 100) / 100;
  const rawPrincipalPart = Math.max(0, emiAmount - interestPart);
  const principalPart = Math.min(remainingPrincipal, Math.round(rawPrincipalPart * 100) / 100);
  const newRemaining = Math.max(0, Math.round((remainingPrincipal - principalPart) * 100) / 100);
  return { principalPart, interestPart, newRemaining };
}

export interface AmortizationRow {
  month: number;
  emi: number;
  principal: number;
  interest: number;
  balance: number;
}

export function buildAmortizationSchedule(loan: Pick<Loan, 'principalAmount' | 'annualInterestRate' | 'tenureMonths' | 'emiAmount'>): AmortizationRow[] {
  const rows: AmortizationRow[] = [];
  let balance = loan.principalAmount;
  const emi = loan.emiAmount || calculateEMI(loan.principalAmount, loan.annualInterestRate, loan.tenureMonths);
  for (let m = 1; m <= loan.tenureMonths && balance > 0.01; m++) {
    const split = calculateEmiSplit(balance, loan.annualInterestRate, emi);
    const actualEmi = split.principalPart + split.interestPart;
    balance = split.newRemaining;
    rows.push({
      month: m,
      emi: Math.round(actualEmi * 100) / 100,
      principal: split.principalPart,
      interest: split.interestPart,
      balance,
    });
  }
  return rows;
}
