import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';

const projectRoot = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);

// Lightweight TypeScript module loader supporting @/* path aliases for unit tests
const moduleCache = new Map();
function loadTsModule(relOrAbsPath) {
  const absPath = path.isAbsolute(relOrAbsPath)
    ? relOrAbsPath
    : path.join(projectRoot, relOrAbsPath);
  const resolved = fs.existsSync(absPath) ? absPath : `${absPath}.ts`;
  if (moduleCache.has(resolved)) return moduleCache.get(resolved).exports;

  const source = fs.readFileSync(resolved, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });

  const mod = { exports: {} };
  moduleCache.set(resolved, mod);

  const localRequire = (specifier) => {
    if (specifier === 'expo-speech') {
      return { stop: () => {}, speak: () => {} };
    }
    if (specifier === 'react-native') {
      return { Platform: { OS: 'android' } };
    }
    if (specifier.startsWith('@/')) {
      return loadTsModule(path.join(projectRoot, 'src', specifier.slice(2)));
    }
    if (specifier.startsWith('./') || specifier.startsWith('../')) {
      return loadTsModule(path.resolve(path.dirname(resolved), specifier));
    }
    return require(specifier);
  };

  // Execute as CommonJS module
  const cjsFn = new Function('exports', 'require', 'module', '__filename', '__dirname', outputText);
  cjsFn(mod.exports, localRequire, mod, resolved, path.dirname(resolved));
  return mod.exports;
}

const { DEFAULT_CATEGORIES } = loadTsModule('src/db/schema.ts');
const { parseBankSms } = loadTsModule('src/services/smsParser.ts');
const { parseNaturalLanguageTransaction } = loadTsModule('src/services/voiceEntry.ts');
const { calculateEMI } = loadTsModule('src/utils/financeMath.ts');
const { computeCategoryNetSpend, summarizeTransactions } = loadTsModule('src/utils/transactionMetrics.ts');

const accounts = [
  {
    id: 'acc_hdfc',
    name: 'HDFC Bank 1234',
    type: 'bank',
    balance: 50000,
    currency: 'INR',
    color: '#2563EB',
    icon: 'business',
    isDefault: true,
    createdAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'acc_sbi',
    name: 'SBI Savings 5678',
    type: 'bank',
    balance: 20000,
    currency: 'INR',
    color: '#059669',
    icon: 'business',
    isDefault: false,
    createdAt: '2026-12-01T00:00:00Z',
  },
];

const rules = [
  {
    id: 'mcr_1',
    merchantKey: 'customcafe',
    merchantDisplay: 'CustomCafe',
    categoryId: 'cat_food',
    assignCount: 3,
    isConfirmedRule: true,
    updatedAt: '2026-12-01T00:00:00Z',
  },
];

const ctx = { categories: DEFAULT_CATEGORIES, accounts, rules };

console.log('Running Smart Bank SMS Detection & Regression Tests...');

// 1. Debit transaction
{
  const res = parseBankSms(
    {
      senderId: 'AD-HDFCBK',
      body: 'Your A/C XXXX1234 has been debited by INR 500.00 on 08-12-2026 at Swiggy. UPI Ref 634128901234. Avl Bal: INR 49,500.00.',
      timestampMs: Date.now(),
    },
    ctx
  );
  assert.equal(res.isFinancialTransaction, true);
  assert.equal(res.classification, 'expense');
  assert.equal(res.amount, 500);
  assert.equal(res.bankName, 'HDFC Bank');
  assert.equal(res.accountSuffix, '1234');
  assert.equal(res.referenceNumber, '634128901234');
  assert.equal(res.suggestedCategoryId, 'cat_food');
  assert.equal(res.suggestedAccountId, 'acc_hdfc');
}

// 2. Credit transaction
{
  const res = parseBankSms(
    {
      senderId: 'VM-ICICIB',
      body: 'Your account XX5678 has been credited with Rs. 45,000.00 on 08-12-2026 by ACME TECH. Avl Bal Rs. 65,000.',
      timestampMs: Date.now(),
    },
    ctx
  );
  assert.equal(res.isFinancialTransaction, true);
  assert.equal(res.classification, 'income');
  assert.equal(res.amount, 45000);
  assert.equal(res.bankName, 'ICICI Bank');
  assert.equal(res.accountSuffix, '5678');
}

// 3. Salary credit
{
  const res = parseBankSms(
    {
      senderId: 'AX-SBIINB',
      body: 'Salary credited: INR 45,000 to A/C XXXXX5678 on 01-12-2026. Ref NEFT998812.',
      timestampMs: Date.now(),
    },
    ctx
  );
  assert.equal(res.isFinancialTransaction, true);
  assert.equal(res.classification, 'income');
  assert.equal(res.amount, 45000);
  assert.equal(res.suggestedCategoryId, 'cat_salary');
}

// 4. UPI payment (Axis Bank format)
{
  const res = parseBankSms(
    {
      senderId: 'JD-AXISBK',
      body: 'UPI transaction of Rs. 250 paid to uber@axisbank from A/C XX1234. UPI Ref No: 441122334455.',
      timestampMs: Date.now(),
    },
    ctx
  );
  assert.equal(res.isFinancialTransaction, true);
  assert.equal(res.classification, 'expense');
  assert.equal(res.amount, 250);
  assert.equal(res.suggestedCategoryId, 'cat_transport');
  assert.equal(res.bankName, 'Axis Bank');
}

// 5. Kotak / ₹ format Shopping
{
  const res = parseBankSms(
    {
      senderId: 'BZ-KOTAKB',
      body: 'Spent ₹1,299.00 on Kotak Card ending 1234 at Amazon on 07-12-2026. Avl limit Rs. 98,701.',
      timestampMs: Date.now(),
    },
    ctx
  );
  assert.equal(res.isFinancialTransaction, true);
  assert.equal(res.classification, 'expense');
  assert.equal(res.amount, 1299);
  assert.equal(res.suggestedCategoryId, 'cat_shopping');
  assert.equal(res.bankName, 'Kotak Mahindra Bank');
}

// 6. Refund
{
  const res = parseBankSms(
    {
      senderId: 'AD-HDFCBK',
      body: 'Refund of Rs. 500 credited to your account XX1234 from Amazon. Ref RFD772211.',
      timestampMs: Date.now(),
    },
    ctx
  );
  assert.equal(res.isFinancialTransaction, true);
  assert.equal(res.classification, 'refund');
  assert.equal(res.amount, 500);
}

// 7. Own-account transfer
{
  const res = parseBankSms(
    {
      senderId: 'AX-SBIINB',
      body: 'Rs. 10,000 transferred to your own a/c XX5678 from A/C XX1234. Ref TRF112233.',
      timestampMs: Date.now(),
    },
    ctx
  );
  assert.equal(res.isFinancialTransaction, true);
  assert.equal(res.classification, 'transfer');
  assert.equal(res.amount, 10000);
}

// 8. Failed transaction -> ignore
{
  const res = parseBankSms(
    {
      senderId: 'AD-HDFCBK',
      body: 'Your UPI transaction of INR 850.00 to Zomato failed due to insufficient balance.',
      timestampMs: Date.now(),
    },
    ctx
  );
  assert.equal(res.isFinancialTransaction, false);
  assert.equal(res.ignoreReason, 'ignored_failed');
}

// 9. OTP message -> ignore
{
  const res = parseBankSms(
    {
      senderId: 'AD-HDFCBK',
      body: '847291 is your OTP for transaction of INR 2,500 at Flipkart. Do not share with anyone.',
      timestampMs: Date.now(),
    },
    ctx
  );
  assert.equal(res.isFinancialTransaction, false);
  assert.equal(res.ignoreReason, 'ignored_otp');
}

// 10. Promotional SMS -> ignore
{
  const res = parseBankSms(
    {
      senderId: 'VM-HDFCCC',
      body: 'Congratulations! You have a pre-approved instant loan of Rs. 5,00,000. Apply now at bit.ly/offer!',
      timestampMs: Date.now(),
    },
    ctx
  );
  assert.equal(res.isFinancialTransaction, false);
  assert.equal(res.ignoreReason, 'ignored_promo');
}

// 11. Balance enquiry -> ignore
{
  const res = parseBankSms(
    {
      senderId: 'AX-SBIINB',
      body: 'Available balance in your A/C XX5678 as on 08-12-2026 is INR 24,500.50.',
      timestampMs: Date.now(),
    },
    ctx
  );
  assert.equal(res.isFinancialTransaction, false);
  assert.equal(res.ignoreReason, 'ignored_balance');
}

// 12. Unknown transaction -> needs_review
{
  const res = parseBankSms(
    {
      senderId: 'VM-PNBSMS',
      body: 'Your A/C XX9988 update: INR 750.00 processed under adjustment entry #ADJ001.',
      timestampMs: Date.now(),
    },
    ctx
  );
  assert.equal(res.isFinancialTransaction, true);
  assert.equal(res.classification, 'needs_review');
  assert.equal(res.amount, 750);
}

// 13. Duplicate SMS produces identical dedupKey
{
  const msg = {
    senderId: 'AD-HDFCBK',
    body: 'Your A/C XXXX1234 has been debited by INR 500.00 at Swiggy. UPI Ref 634128901234.',
    timestampMs: Date.now(),
  };
  const a = parseBankSms(msg, ctx);
  const b = parseBankSms(msg, ctx);
  assert.equal(a.dedupKey, b.dedupKey);
}

// 14. Learned merchant-category rule applied
{
  const res = parseBankSms(
    {
      senderId: 'AD-HDFCBK',
      body: 'INR 199.00 debited from A/C XX1234 paid to CustomCafe. Ref 88990011.',
      timestampMs: Date.now(),
    },
    ctx
  );
  assert.equal(res.isFinancialTransaction, true);
  assert.equal(res.suggestedCategoryId, 'cat_food');
}

// 15. Financial calculations: refunds reduce net spending, transfers stay neutral
{
  const sampleTxns = [
    {
      id: '1', type: 'income', amount: 50000, categoryId: 'cat_salary',
      accountId: 'acc_hdfc', toAccountId: null, title: 'Salary', note: '',
      receiptUri: null, date: '2026-12-01', timestamp: '', recurringId: null, createdAt: '',
    },
    {
      id: '2', type: 'expense', amount: 2000, categoryId: 'cat_shopping',
      accountId: 'acc_hdfc', toAccountId: null, title: 'Amazon', note: '',
      receiptUri: null, date: '2026-12-02', timestamp: '', recurringId: null, createdAt: '',
    },
    {
      id: '3', type: 'income', amount: 500, categoryId: 'cat_shopping',
      accountId: 'acc_hdfc', toAccountId: null, title: 'Amazon Refund', note: '',
      receiptUri: null, date: '2026-12-03', timestamp: '', recurringId: null, isRefund: true, createdAt: '',
    },
    {
      id: '4', type: 'transfer', amount: 10000, categoryId: 'cat_transfer',
      accountId: 'acc_hdfc', toAccountId: 'acc_sbi', title: 'Own Transfer', note: '',
      receiptUri: null, date: '2026-12-04', timestamp: '', recurringId: null, createdAt: '',
    },
  ];
  const summary = summarizeTransactions(sampleTxns);
  assert.equal(summary.income, 50000, 'Refunds & transfers must not inflate income');
  assert.equal(summary.expense, 1500, 'Refund must reduce net spending from 2000 to 1500');
  assert.equal(summary.netFlow, 48500);

  const catSpend = computeCategoryNetSpend(sampleTxns);
  assert.equal(catSpend.get('cat_shopping'), 1500);
}

// 16. Existing voice NLP & EMI math still intact
{
  const parsedVoice = parseNaturalLanguageTransaction('Spent 350 on lunch', DEFAULT_CATEGORIES, accounts);
  assert.equal(parsedVoice.type, 'expense');
  assert.equal(parsedVoice.amount, 350);
  assert.equal(parsedVoice.categoryId, 'cat_food');
  assert.ok(calculateEMI(180000, 9.5, 24) > 8200);
}

console.log('ALL 16 SMS & FINANCIAL REGRESSION ASSERTIONS PASSED!');
