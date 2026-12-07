import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

import { Account, Category, TransactionType } from '@/types/finance';
import { getTodayISO, toISODate } from '@/utils/format';

export interface ParsedVoiceTransaction {
  type: TransactionType;
  amount: number | null;
  title: string;
  categoryId: string;
  accountId: string;
  date: string;
  confidence: 'high' | 'medium' | 'low';
}

const KEYWORD_CATEGORY_MAP: { keywords: string[]; categoryId: string }[] = [
  { keywords: ['lunch', 'dinner', 'breakfast', 'coffee', 'cafe', 'tea', 'restaurant', 'pizza', 'burger', 'snack', 'food', 'swiggy', 'zomato'], categoryId: 'cat_food' },
  { keywords: ['grocery', 'groceries', 'milk', 'vegetables', 'fruits', 'supermarket', 'mart', 'bread', 'rice'], categoryId: 'cat_groceries' },
  { keywords: ['uber', 'ola', 'cab', 'taxi', 'metro', 'bus', 'fuel', 'petrol', 'diesel', 'parking', 'train', 'auto', 'commute'], categoryId: 'cat_transport' },
  { keywords: ['rent', 'maintenance', 'house', 'apartment', 'landlord'], categoryId: 'cat_housing' },
  { keywords: ['electricity', 'water', 'gas', 'wifi', 'internet', 'broadband', 'recharge', 'bill', 'phone'], categoryId: 'cat_utilities' },
  { keywords: ['amazon', 'flipkart', 'shoes', 'clothes', 'shirt', 'shopping', 'mall', 'dress'], categoryId: 'cat_shopping' },
  { keywords: ['doctor', 'medicine', 'pharmacy', 'hospital', 'clinic', 'medical', 'health', 'checkup'], categoryId: 'cat_health' },
  { keywords: ['movie', 'cinema', 'netflix', 'spotify', 'game', 'concert', 'entertainment'], categoryId: 'cat_entertainment' },
  { keywords: ['subscription', 'icloud', 'youtube', 'prime', 'membership'], categoryId: 'cat_subscriptions' },
  { keywords: ['emi', 'loan', 'installment'], categoryId: 'cat_emi' },
  { keywords: ['course', 'book', 'tuition', 'college', 'school', 'exam'], categoryId: 'cat_education' },
  { keywords: ['flight', 'hotel', 'trip', 'travel', 'vacation', 'booking'], categoryId: 'cat_travel' },
  { keywords: ['salary', 'payroll', 'paycheck', 'stipend'], categoryId: 'cat_salary' },
  { keywords: ['freelance', 'client', 'consulting', 'project', 'invoice'], categoryId: 'cat_freelance' },
  { keywords: ['dividend', 'interest', 'stock', 'mutual fund', 'investment'], categoryId: 'cat_investment' },
  { keywords: ['refund', 'cashback', 'gift', 'bonus', 'prize'], categoryId: 'cat_gift' },
];

export function parseNaturalLanguageTransaction(
  rawText: string,
  categories: Category[],
  accounts: Account[]
): ParsedVoiceTransaction {
  const text = rawText.trim();
  const lower = text.toLowerCase();

  // 1. Detect type
  let type: TransactionType = 'expense';
  if (
    /\b(received|earned|credited|salary|income|got paid|refund|cashback|bonus|freelance)\b/.test(
      lower
    )
  ) {
    type = 'income';
  } else if (/\b(transfer|moved|sent to)\b/.test(lower) && accounts.length > 1) {
    // Only mark transfer if explicitly talking about moving between accounts
    const matchedAccounts = accounts.filter((a) => lower.includes(a.name.toLowerCase()));
    if (matchedAccounts.length >= 2) {
      type = 'transfer';
    }
  }

  // 2. Extract amount (first number, supporting commas & decimals)
  const amountMatch = text.match(/(?:₹|\$|€|£|rs\.?|inr|usd)?\s*(\d[\d,]*(?:\.\d{1,2})?)/i);
  const amount = amountMatch ? Number(amountMatch[1].replace(/,/g, '')) : null;

  // 3. Extract date
  let date = getTodayISO();
  if (/\byesterday\b/.test(lower)) {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    date = toISODate(d);
  }

  // 4. Match category
  let categoryId = type === 'income' ? 'cat_salary' : 'cat_other';
  for (const rule of KEYWORD_CATEGORY_MAP) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      const exists = categories.find((c) => c.id === rule.categoryId);
      if (exists) {
        categoryId = exists.id;
        break;
      }
    }
  }

  // 5. Match account
  let accountId = accounts.find((a) => a.isDefault)?.id || accounts[0]?.id || '';
  for (const acc of accounts) {
    const accName = acc.name.toLowerCase();
    const accWords = accName.split(/\s+/);
    if (lower.includes(accName) || accWords.some((w) => w.length >= 3 && lower.includes(w))) {
      accountId = acc.id;
      break;
    }
  }

  // 6. Clean title
  let cleanedTitle = text
    .replace(/(?:spent|paid|bought|received|earned|got|added|logged|for|on|at|from|via|in|to|yesterday|today)\b/gi, ' ')
    .replace(/(?:₹|\$|€|£|rs\.?|inr|usd)?\s*\d[\d,]*(?:\.\d{1,2})?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanedTitle) {
    const cat = categories.find((c) => c.id === categoryId);
    cleanedTitle = cat ? cat.name : type === 'income' ? 'Income Entry' : 'Expense Entry';
  } else {
    cleanedTitle = cleanedTitle.charAt(0).toUpperCase() + cleanedTitle.slice(1);
  }

  const confidence: 'high' | 'medium' | 'low' =
    amount !== null && amount > 0 && categoryId !== 'cat_other'
      ? 'high'
      : amount !== null && amount > 0
      ? 'medium'
      : 'low';

  return {
    type,
    amount,
    title: cleanedTitle,
    categoryId,
    accountId,
    date,
    confidence,
  };
}

export function startWebSpeechDictation(
  onResult: (transcript: string) => void,
  onError: (message: string) => void
): (() => void) | null {
  if (Platform.OS !== 'web') {
    onError(
      'Continuous voice-to-text requires a native development build in Expo Go. Use your Android keyboard mic right in the input box!'
    );
    return null;
  }
  const g = globalThis as any;
  const SpeechRecognition = g.SpeechRecognition || g.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    onError('Browser speech recognition is unavailable.');
    return null;
  }
  const recognition = new SpeechRecognition();
  recognition.lang = 'en-US';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.onresult = (event: any) => {
    const transcript = event?.results?.[0]?.[0]?.transcript || '';
    if (transcript) onResult(transcript);
  };
  recognition.onerror = (event: any) => {
    onError(event?.error || 'Speech recognition error');
  };
  recognition.start();
  return () => {
    try {
      recognition.stop();
    } catch {
      // ignore
    }
  };
}

export function speakTextSafely(text: string) {
  try {
    Speech.stop();
    Speech.speak(text, { rate: 1.0, pitch: 1.0 });
  } catch {
    // ignore if TTS unavailable
  }
}
