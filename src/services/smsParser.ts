import {
  Account,
  Category,
  MerchantCategoryRule,
  SmsClassification,
} from '@/types/finance';

export interface RawSmsInput {
  messageId?: string | null;
  senderId?: string | null;
  body: string;
  timestampMs?: number;
}

export type SmsIgnoreReason =
  | 'ignored_otp'
  | 'ignored_failed'
  | 'ignored_balance'
  | 'ignored_promo'
  | 'ignored_non_financial';

export interface ParsedBankSmsResult {
  isFinancialTransaction: boolean;
  ignoreReason?: SmsIgnoreReason;
  dedupKey: string;
  smsMessageId: string | null;
  senderId: string;
  referenceNumber: string | null;
  amount: number;
  currency: string;
  classification: SmsClassification;
  merchant: string;
  bankName: string | null;
  accountSuffix: string | null;
  suggestedCategoryId: string;
  suggestedAccountId: string | null;
  transactionDate: string; // YYYY-MM-DD
  transactionTime: string; // HH:mm:ss
  confidence: 'high' | 'medium' | 'low';
  notes: string;
}

const BANK_SENDER_MAP: { pattern: RegExp; bank: string }[] = [
  { pattern: /hdfc/i, bank: 'HDFC Bank' },
  { pattern: /icici/i, bank: 'ICICI Bank' },
  { pattern: /sbi|sbin|sbipsg|cbssbi/i, bank: 'State Bank of India' },
  { pattern: /axis/i, bank: 'Axis Bank' },
  { pattern: /kotak/i, bank: 'Kotak Mahindra Bank' },
  { pattern: /idfc/i, bank: 'IDFC FIRST Bank' },
  { pattern: /indus/i, bank: 'IndusInd Bank' },
  { pattern: /yesb/i, bank: 'YES Bank' },
  { pattern: /bob|baroda/i, bank: 'Bank of Baroda' },
  { pattern: /pnb/i, bank: 'Punjab National Bank' },
  { pattern: /canara|cnrb/i, bank: 'Canara Bank' },
  { pattern: /union|ubin/i, bank: 'Union Bank' },
  { pattern: /fed|federal/i, bank: 'Federal Bank' },
  { pattern: /rbl/i, bank: 'RBL Bank' },
  { pattern: /paytm|pytm/i, bank: 'Paytm Payments Bank' },
  { pattern: /airtel/i, bank: 'Airtel Payments Bank' },
  { pattern: /slice|cred|jupiter|fi\b|niyo/i, bank: 'Fintech Card' },
];

const MERCHANT_CATEGORY_KEYWORDS: {
  keywords: string[];
  categoryNames: string[];
  fallbackId: string;
}[] = [
  { keywords: ['swiggy', 'zomato', 'eatsure', 'dominos', 'mcdonald', 'kfc', 'starbucks', 'cafe', 'restaurant', 'dining', 'bakery', 'food'], categoryNames: ['food & dining', 'food'], fallbackId: 'cat_food' },
  { keywords: ['uber', 'ola', 'rapido', 'metro', 'irctc', 'redbus', 'fastag', 'toll', 'parking', 'cab', 'auto'], categoryNames: ['transport'], fallbackId: 'cat_transport' },
  { keywords: ['iocl', 'bpcl', 'hpcl', 'indian oil', 'bharat petroleum', 'petrol', 'diesel', 'fuel', 'shell', 'pump'], categoryNames: ['fuel', 'transport'], fallbackId: 'cat_transport' },
  { keywords: ['amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'tatacliq', 'croma', 'reliance digital', 'mall'], categoryNames: ['shopping'], fallbackId: 'cat_shopping' },
  { keywords: ['blinkit', 'zepto', 'instamart', 'bigbasket', 'dmart', 'reliance fresh', 'jiomart', 'grocery', 'supermarket'], categoryNames: ['groceries'], fallbackId: 'cat_groceries' },
  { keywords: ['electricity', 'bescom', 'msedcl', 'tata power', 'adani', 'water bill', 'gas', 'broadband', 'airtel', 'jio', 'vi ', 'bsnl', 'recharge', 'billdesk', 'bbps'], categoryNames: ['bills', 'utilities & bills', 'utilities'], fallbackId: 'cat_utilities' },
  { keywords: ['apollo', 'medplus', 'pharmeasy', '1mg', 'hospital', 'clinic', 'pharmacy', 'diagnostic', 'lab', 'doctor'], categoryNames: ['health & medical', 'health'], fallbackId: 'cat_health' },
  { keywords: ['netflix', 'spotify', 'youtube', 'hotstar', 'prime video', 'sony liv', 'apple.com', 'google play', 'subscription'], categoryNames: ['subscriptions'], fallbackId: 'cat_subscriptions' },
  { keywords: ['bookmyshow', 'pvr', 'inox', 'cinema', 'movie', 'gaming', 'steam'], categoryNames: ['entertainment'], fallbackId: 'cat_entertainment' },
  { keywords: ['atm', 'cash withdrawal', 'self withdrawal'], categoryNames: ['cash', 'other'], fallbackId: 'cat_other' },
  { keywords: ['salary', 'payroll', 'stipend', 'wages'], categoryNames: ['salary'], fallbackId: 'cat_salary' },
  { keywords: ['freelance', 'consulting', 'payout', 'invoice', 'upwork', 'fiverr', 'razorpay'], categoryNames: ['freelance'], fallbackId: 'cat_freelance' },
  { keywords: ['emi', 'loan', 'bajaj finserv', 'instalment', 'installment'], categoryNames: ['emi & loans'], fallbackId: 'cat_emi' },
  { keywords: ['makemytrip', 'goibibo', 'indigo', 'air india', 'vistara', 'oyo', 'airbnb', 'flight', 'hotel'], categoryNames: ['travel'], fallbackId: 'cat_travel' },
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatTimestampParts(timestampMs?: number): { date: string; time: string } {
  const d = timestampMs ? new Date(timestampMs) : new Date();
  if (isNaN(d.getTime())) {
    const now = new Date();
    return {
      date: `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`,
      time: `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`,
    };
  }
  return {
    date: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
    time: `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`,
  };
}

function simpleHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

function detectBankName(senderId: string, body: string): string | null {
  const combined = `${senderId} ${body}`;
  for (const item of BANK_SENDER_MAP) {
    if (item.pattern.test(combined)) {
      return item.bank;
    }
  }
  return null;
}

function extractAccountSuffix(body: string): string | null {
  const patterns = [
    /(?:a\/c|ac|acct|account|card)\s*(?:no\.?|number|ending|xx+|x+|\*+)?\s*[:\-]?\s*[xX\*]*(\d{4})\b/i,
    /[xX\*]{2,}(\d{4})\b/,
    /ending\s+(?:with\s+)?(\d{4})\b/i,
  ];
  for (const p of patterns) {
    const m = body.match(p);
    if (m?.[1]) return m[1];
  }
  return null;
}

function extractReferenceNumber(body: string): string | null {
  const patterns = [
    /(?:upi\s*ref(?:\s*no\.?)?|utr(?:\s*no\.?)?|ref(?:\s*no\.?|\s*id|#|:)?|txn(?:\s*id|\s*ref)?|imps\s*ref)\s*[:#\-]?\s*([A-Z0-9]{6,22})/i,
  ];
  for (const p of patterns) {
    const m = body.match(p);
    if (m?.[1]) return m[1].toUpperCase();
  }
  return null;
}

function extractTransactionAmount(body: string): { amount: number; currency: string } | null {
  // Remove trailing available balance / limit snippets so we never capture balance instead of txn amount
  const sanitized = body
    .replace(/(?:avl\.?\s*bal|available\s*bal(?:ance)?|bal(?:ance)?|a\/c\s*bal|limit)\s*[:\-]?\s*(?:inr|rs\.?|₹)?\s*[\d,]+(?:\.\d{1,2})?/gi, ' ')
    .replace(/(?:a\/c|ac|acct|account|card)\s*(?:no\.?|number|ending)?\s*[xX\*]*\d{4,}/gi, ' ');

  const currencyPattern = /(inr|rs\.?|₹)\s*([\d,]+(?:\.\d{1,2})?)/i;
  const match = sanitized.match(currencyPattern);
  if (match?.[2]) {
    const value = Number(match[2].replace(/,/g, ''));
    if (!isNaN(value) && value > 0) {
      const sym = match[1].toUpperCase().includes('INR') ? 'INR' : 'INR';
      return { amount: value, currency: sym };
    }
  }

  // Fallback pattern like "debited by 500.00" or "500.00 INR"
  const trailingCurrency = sanitized.match(/([\d,]+(?:\.\d{1,2})?)\s*(inr|rs\.?|₹)/i);
  if (trailingCurrency?.[1]) {
    const value = Number(trailingCurrency[1].replace(/,/g, ''));
    if (!isNaN(value) && value > 0) {
      return { amount: value, currency: 'INR' };
    }
  }

  const verbAmount = sanitized.match(
    /(?:debited|credited|paid|spent|withdrawn|deposited|received|transferred|refund(?:ed)?)\s+(?:by|with|for|of)?\s*([\d,]+(?:\.\d{1,2})?)/i
  );
  if (verbAmount?.[1]) {
    const value = Number(verbAmount[1].replace(/,/g, ''));
    if (!isNaN(value) && value > 0) {
      return { amount: value, currency: 'INR' };
    }
  }

  return null;
}

function extractSmsDateOverride(body: string, fallbackDate: string): string {
  // Match DD-MM-YYYY, DD/MM/YYYY, DD-MM-YY, DD-MMM-YY/YYYY
  const numeric = body.match(/\b(\d{1,2})[-\/](\d{1,2})[-\/](\d{2,4})\b/);
  if (numeric) {
    const day = Number(numeric[1]);
    const month = Number(numeric[2]);
    let year = Number(numeric[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 2020 && year <= 2035) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }
  const monthNames: Record<string, number> = {
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
    jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
  };
  const named = body.match(/\b(\d{1,2})[-\s]([A-Za-z]{3})[-\s](\d{2,4})\b/);
  if (named) {
    const day = Number(named[1]);
    const mon = monthNames[named[2].toLowerCase()];
    let year = Number(named[3]);
    if (year < 100) year += 2000;
    if (mon && day >= 1 && day <= 31 && year >= 2020 && year <= 2035) {
      return `${year}-${pad2(mon)}-${pad2(day)}`;
    }
  }
  return fallbackDate;
}

function extractMerchantOrParty(
  body: string,
  classification: SmsClassification,
  bankName: string | null
): string {
  const cleanPiece = (raw: string): string => {
    let s = raw
      .replace(/^(?:vpa|upi|info|merchant|mrchnt)[:\/\-\s]*/i, '')
      .replace(/\s*(?:on|at|ref|utr|avl|bal|available|not you|if not|call|upi ref).*$/i, '')
      .replace(/[.\-_,;:]+$/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (s.includes('@')) {
      // VPA like swiggy@axisbank -> Swiggy
      s = s.split('@')[0].replace(/[._-]+/g, ' ').trim();
    }
    if (!s || /^\d{4,}$/.test(s) || s.length < 2) return '';
    return s
      .split(' ')
      .slice(0, 4)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  };

  if (/\bsalary\b/i.test(body)) return 'Salary Credit';
  if (/\batm\b|cash withdrawal/i.test(body)) return 'ATM Cash Withdrawal';
  if (classification === 'refund') {
    const mRef = body.match(/(?:refund|reversal)\s+(?:from|by|of)?\s*([A-Za-z0-9@._&\s-]{2,35})/i);
    const cleaned = mRef?.[1] ? cleanPiece(mRef[1]) : '';
    if (cleaned && !/^(?:rs|inr|your|account|a\/c)/i.test(cleaned)) {
      return `Refund: ${cleaned}`;
    }
    return bankName ? `${bankName} Refund` : 'Merchant Refund';
  }

  const patterns = [
    /(?:paid\s+to|sent\s+to|transferred\s+to|purchase\s+at|spent\s+(?:at|on)|towards)\s+([A-Za-z0-9@._&\s-]{2,40})/i,
    /(?:info|vpa|to|at|from)\s*[:\/\-]\s*([A-Za-z0-9@._&\s-]{2,40})/i,
    /\bUPI\/(?:P2M|P2A|DR|CR)?\/?\d*\/([A-Za-z0-9@._&\s-]{2,35})/i,
    /(?:credited\s+by|received\s+from|deposited\s+by)\s+([A-Za-z0-9@._&\s-]{2,40})/i,
  ];

  for (const p of patterns) {
    const m = body.match(p);
    if (m?.[1]) {
      const cleaned = cleanPiece(m[1]);
      if (
        cleaned &&
        !/^(?:your|account|a\/c|ac|bank|inr|rs|upi|self)$/i.test(cleaned)
      ) {
        return cleaned;
      }
    }
  }

  if (classification === 'transfer') return 'Own Account Transfer';
  if (classification === 'income') return bankName ? `${bankName} Credit` : 'Bank Credit';
  if (classification === 'expense') return bankName ? `${bankName} Debit` : 'Bank Expense';
  return bankName ? `${bankName} Transaction` : 'Bank Transaction';
}

export function suggestCategoryForSms(params: {
  merchant: string;
  body: string;
  classification: SmsClassification;
  categories: Category[];
  rules: MerchantCategoryRule[];
}): string {
  const { merchant, body, classification, categories, rules } = params;
  const catIds = new Set(categories.map((c) => c.id));

  // 1. Learned user merchant-category rule takes highest priority
  const normMerchant = merchant.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const matchedRule = rules.find(
    (r) =>
      r.isConfirmedRule &&
      (normMerchant === r.merchantKey || normMerchant.includes(r.merchantKey)) &&
      catIds.has(r.categoryId)
  );
  if (matchedRule) {
    return matchedRule.categoryId;
  }

  if (classification === 'transfer' && catIds.has('cat_transfer')) {
    return 'cat_transfer';
  }

  // 2. Keyword match against user's existing categories (supports custom categories like Fuel/Bills/Cash)
  const hay = `${merchant} ${body}`.toLowerCase();
  for (const rule of MERCHANT_CATEGORY_KEYWORDS) {
    if (rule.keywords.some((kw) => hay.includes(kw))) {
      const byName = categories.find((c) =>
        rule.categoryNames.some((n) => c.name.toLowerCase() === n || c.name.toLowerCase().includes(n))
      );
      if (byName) return byName.id;
      if (catIds.has(rule.fallbackId)) return rule.fallbackId;
    }
  }

  if (classification === 'income') {
    return catIds.has('cat_salary') ? 'cat_salary' : categories[0]?.id || 'cat_other';
  }
  if (classification === 'refund') {
    return catIds.has('cat_shopping') ? 'cat_shopping' : 'cat_other';
  }
  return catIds.has('cat_other') ? 'cat_other' : categories[0]?.id || 'cat_other';
}

function matchAccountByDetails(
  accounts: Account[],
  bankName: string | null,
  accountSuffix: string | null
): string | null {
  if (accountSuffix) {
    const bySuffix = accounts.find((a) => a.name.includes(accountSuffix));
    if (bySuffix) return bySuffix.id;
  }
  if (bankName) {
    const firstWord = bankName.toLowerCase().split(' ')[0];
    const byBank = accounts.find((a) => a.name.toLowerCase().includes(firstWord));
    if (byBank) return byBank.id;
  }
  const bankAcc = accounts.find((a) => a.type === 'bank' || a.isDefault);
  return bankAcc?.id || accounts[0]?.id || null;
}

export function parseBankSms(
  input: RawSmsInput,
  context: {
    categories: Category[];
    accounts: Account[];
    rules: MerchantCategoryRule[];
  }
): ParsedBankSmsResult {
  const body = (input.body || '').trim();
  const lower = body.toLowerCase();
  const senderId = (input.senderId || 'MANUAL').trim().toUpperCase();
  const smsMessageId = input.messageId ?? null;
  const { date: msgDate, time: msgTime } = formatTimestampParts(input.timestampMs);

  const buildIgnored = (reason: SmsIgnoreReason): ParsedBankSmsResult => {
    const keySource = smsMessageId ? `id:${smsMessageId}` : `ign:${senderId}:${msgDate}:${simpleHash(body)}`;
    return {
      isFinancialTransaction: false,
      ignoreReason: reason,
      dedupKey: keySource,
      smsMessageId,
      senderId,
      referenceNumber: null,
      amount: 0,
      currency: 'INR',
      classification: 'needs_review',
      merchant: '',
      bankName: detectBankName(senderId, body),
      accountSuffix: null,
      suggestedCategoryId: 'cat_other',
      suggestedAccountId: null,
      transactionDate: msgDate,
      transactionTime: msgTime,
      confidence: 'low',
      notes: '',
    };
  };

  if (!body || body.length < 10) {
    return buildIgnored('ignored_non_financial');
  }

  // 1. Strictly ignore OTPs & verification codes
  if (
    /\b(otp|one[\s-]?time\s*password|verification\s*code|auth\s*code|mpin|cvv)\b/i.test(lower) ||
    (/\bdo\s+not\s+share\b/i.test(lower) && /\b\d{4,8}\b/.test(lower) && !/\b(debited|credited|paid|refund)\b/i.test(lower))
  ) {
    return buildIgnored('ignored_otp');
  }

  // 2. Ignore failed / declined / unsuccessful transactions
  if (
    /\b(failed|declined|unsuccessful|rejected|timed\s*out|could\s+not\s+be\s+processed|insufficient\s+(?:funds|balance)|transaction\s+declined)\b/i.test(
      lower
    )
  ) {
    return buildIgnored('ignored_failed');
  }

  // 3. Ignore promotional / marketing offers
  const hasPromoSignal = /\b(pre[\s-]?approved|apply\s+now|offer\s+valid|click\s+here|bit\.ly|tinyurl|reward\s+points\s+expir|upgrade\s+your\s+card|congratulations|win\s+up\s+to|cashback\s+offer|instant\s+loan|zero\s+processing\s+fee)\b/i.test(
    lower
  );
  const hasCompletedTxnVerb = /\b(debited|credited|withdrawn|deposited|paid\s+to|spent\s+(?:at|on)|refund(?:ed)?\s+of|upi\s+transaction)\b/i.test(
    lower
  );
  if (hasPromoSignal && !hasCompletedTxnVerb) {
    return buildIgnored('ignored_promo');
  }

  // 4. Ignore pure balance enquiries (no transaction action verb)
  const hasBalanceWord = /\b(available\s+balance|avl\.?\s*bal|current\s+balance|account\s+balance)\b/i.test(
    lower
  );
  if (hasBalanceWord && !hasCompletedTxnVerb && !/\b(transferred|received|purchase|payment)\b/i.test(lower)) {
    return buildIgnored('ignored_balance');
  }

  // 5. Extract amount & check if message looks financial
  const amountInfo = extractTransactionAmount(body);
  const hasFinancialKeyword =
    /\b(a\/c|acct|account|bank|upi|imps|neft|rtgs|card|debited|credited|withdrawn|deposited|received|transferred|purchase|payment|refund|reversal|salary)\b/i.test(
      lower
    );

  if (!amountInfo || !hasFinancialKeyword) {
    return buildIgnored('ignored_non_financial');
  }

  const bankName = detectBankName(senderId, body);
  const accountSuffix = extractAccountSuffix(body);
  const referenceNumber = extractReferenceNumber(body);
  const transactionDate = extractSmsDateOverride(body, msgDate);

  // 6. Classify transaction accurately
  let classification: SmsClassification = 'needs_review';
  let confidence: 'high' | 'medium' | 'low' = 'medium';

  const isRefund = /\b(refund|refunded|reversal|reversed|chargeback)\b/i.test(lower);
  const isOwnTransfer =
    /\b(self\s*transfer|own\s*a\/c|own\s*account|linked\s*account|between\s*your\s*accounts|moved\s+to\s+your)\b/i.test(
      lower
    ) ||
    (/\btransferred\b/i.test(lower) && /\byour\s+(?:own|other|savings|credit\s*card)\b/i.test(lower));
  const isExpense =
    /\b(debited|spent|withdrawn|paid|purchase|deducted|payment\s+of|sent\s+via\s+upi)\b/i.test(
      lower
    );
  const isIncome =
    /\b(salary|payroll|freelance|stipend|dividend|interest\s+credited|credited|deposited|received)\b/i.test(
      lower
    );

  if (isRefund) {
    classification = 'refund';
    confidence = 'high';
  } else if (isOwnTransfer) {
    classification = 'transfer';
    confidence = 'high';
  } else if (isExpense && !isIncome) {
    classification = 'expense';
    confidence = 'high';
  } else if (isIncome && !isExpense) {
    // Do not blindly mark every credit as income if ambiguous (e.g. "credited" with unknown reversal/refund hints)
    if (/\b(salary|payroll|freelance|consulting|deposited|received|credited\s+with|credited\s+to\s+your|salary\s+credited)\b/i.test(lower)) {
      classification = 'income';
      confidence = /\b(salary|payroll|freelance)\b/i.test(lower) ? 'high' : 'medium';
    } else {
      classification = 'needs_review';
      confidence = 'low';
    }
  } else if (isExpense && isIncome) {
    // e.g. "A/C debited ... beneficiary credited" -> outgoing transfer/expense
    if (/your\s+(?:a\/c|ac|account|card).*(?:debited|paid)/i.test(lower)) {
      classification = 'expense';
      confidence = 'medium';
    } else {
      classification = 'needs_review';
      confidence = 'low';
    }
  } else {
    classification = 'needs_review';
    confidence = 'low';
  }

  const merchant = extractMerchantOrParty(body, classification, bankName);
  const suggestedCategoryId = suggestCategoryForSms({
    merchant,
    body,
    classification,
    categories: context.categories,
    rules: context.rules,
  });
  const suggestedAccountId = matchAccountByDetails(context.accounts, bankName, accountSuffix);

  // Build deterministic deduplication key using messageId/ref/amount/date/suffix/sender
  const dedupKey = referenceNumber
    ? `ref:${referenceNumber}:${amountInfo.amount.toFixed(2)}`
    : smsMessageId
    ? `msg:${smsMessageId}`
    : `fp:${senderId}:${amountInfo.amount.toFixed(2)}:${transactionDate}:${accountSuffix || 'na'}:${simpleHash(body)}`;

  // Privacy-safe notes: store only non-sensitive structured descriptors, NEVER full raw SMS body
  const noteParts = ['Detected from Bank SMS'];
  if (bankName) noteParts.push(bankName);
  if (accountSuffix) noteParts.push(`A/C XX${accountSuffix}`);
  if (referenceNumber) noteParts.push(`Ref ${referenceNumber}`);

  return {
    isFinancialTransaction: true,
    dedupKey,
    smsMessageId,
    senderId,
    referenceNumber,
    amount: amountInfo.amount,
    currency: amountInfo.currency,
    classification,
    merchant,
    bankName,
    accountSuffix,
    suggestedCategoryId,
    suggestedAccountId,
    transactionDate,
    transactionTime: msgTime,
    confidence,
    notes: noteParts.join(' • '),
  };
}
