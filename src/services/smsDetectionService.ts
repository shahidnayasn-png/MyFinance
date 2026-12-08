import {
  dbRecordProcessedSms,
  dbUpdateSmsSettings,
} from '@/db/smsDatabase';
import {
  consumePendingNativeQueuedSms,
  getNativeSmsPermissionStatus,
  readHistoricalNativeSms,
} from '@/services/smsNativeBridge';
import { parseBankSms, RawSmsInput } from '@/services/smsParser';
import {
  Account,
  Category,
  MerchantCategoryRule,
  SmsImportPeriod,
} from '@/types/finance';

export interface SmsScanSummary {
  scannedCount: number;
  detectedCount: number;
  duplicateCount: number;
  ignoredCount: number;
}

export function resolveImportWindowMs(params: {
  period: SmsImportPeriod;
  customStartDate?: string | null;
  customEndDate?: string | null;
}): { fromMs: number; toMs: number } {
  const now = Date.now();
  if (params.period === '7d') {
    return { fromMs: now - 7 * 86400_000, toMs: now };
  }
  if (params.period === '30d') {
    return { fromMs: now - 30 * 86400_000, toMs: now };
  }
  if (params.period === '90d') {
    return { fromMs: now - 90 * 86400_000, toMs: now };
  }
  if (params.period === 'custom' && params.customStartDate) {
    const start = new Date(`${params.customStartDate}T00:00:00`).getTime();
    const end = params.customEndDate
      ? new Date(`${params.customEndDate}T23:59:59`).getTime()
      : now;
    if (!isNaN(start)) {
      return {
        fromMs: start,
        toMs: !isNaN(end) && end >= start ? end : now,
      };
    }
  }
  return { fromMs: now, toMs: now };
}

export async function processSmsBatchLocally(
  messages: RawSmsInput[],
  source: 'Bank SMS' | 'Manual SMS Import',
  context: {
    categories: Category[];
    accounts: Account[];
    rules: MerchantCategoryRule[];
  }
): Promise<SmsScanSummary> {
  let detectedCount = 0;
  let duplicateCount = 0;
  let ignoredCount = 0;

  for (const raw of messages) {
    const parsed = parseBankSms(raw, context);

    if (!parsed.isFinancialTransaction) {
      ignoredCount++;
      await dbRecordProcessedSms(
        {
          dedupKey: parsed.dedupKey,
          smsMessageId: parsed.smsMessageId,
          senderId: parsed.senderId,
          referenceNumber: null,
          amount: null,
          transactionDate: parsed.transactionDate,
          accountSuffix: null,
          outcome: parsed.ignoreReason || 'ignored_non_financial',
        },
        null
      );
      continue;
    }

    const res = await dbRecordProcessedSms(
      {
        dedupKey: parsed.dedupKey,
        smsMessageId: parsed.smsMessageId,
        senderId: parsed.senderId,
        referenceNumber: parsed.referenceNumber,
        amount: parsed.amount,
        transactionDate: parsed.transactionDate,
        accountSuffix: parsed.accountSuffix,
        outcome: 'detected',
      },
      {
        dedupKey: parsed.dedupKey,
        smsMessageId: parsed.smsMessageId,
        senderId: parsed.senderId,
        referenceNumber: parsed.referenceNumber,
        amount: parsed.amount,
        currency: parsed.currency,
        classification: parsed.classification,
        merchant: parsed.merchant,
        bankName: parsed.bankName,
        accountSuffix: parsed.accountSuffix,
        suggestedCategoryId: parsed.suggestedCategoryId,
        suggestedAccountId: parsed.suggestedAccountId,
        transactionDate: parsed.transactionDate,
        transactionTime: parsed.transactionTime,
        detectionSource: source,
        confidence: parsed.confidence,
        status: 'pending',
        confirmedTransactionId: null,
        notes: parsed.notes,
      }
    );

    if (res.duplicate) duplicateCount++;
    else if (res.inserted) detectedCount++;
  }

  return {
    scannedCount: messages.length,
    detectedCount,
    duplicateCount,
    ignoredCount,
  };
}

export async function scanHistoricalAndroidSms(params: {
  period: SmsImportPeriod;
  customStartDate?: string | null;
  customEndDate?: string | null;
  categories: Category[];
  accounts: Account[];
  rules: MerchantCategoryRule[];
}): Promise<{ ok: boolean; summary?: SmsScanSummary; error?: string }> {
  const perm = await getNativeSmsPermissionStatus();
  if (!perm.nativeModuleAvailable) {
    return { ok: false, error: perm.reason || 'Native SMS module unavailable.' };
  }
  if (!perm.readSmsGranted) {
    return { ok: false, error: 'READ_SMS permission is not granted.' };
  }

  const queued = await consumePendingNativeQueuedSms();
  let historical: RawSmsInput[] = [];
  if (params.period !== 'new_only') {
    const { fromMs, toMs } = resolveImportWindowMs({
      period: params.period,
      customStartDate: params.customStartDate,
      customEndDate: params.customEndDate,
    });
    historical = await readHistoricalNativeSms(fromMs, toMs, 500);
  }

  const combined = [...queued, ...historical];
  const summary = await processSmsBatchLocally(combined, 'Bank SMS', {
    categories: params.categories,
    accounts: params.accounts,
    rules: params.rules,
  });

  const nowIso = new Date().toISOString();
  await dbUpdateSmsSettings({
    lastScanAt: nowIso,
    lastScanStatus: `Scanned ${summary.scannedCount}, detected ${summary.detectedCount} new`,
  });

  return { ok: true, summary };
}

export async function importBankSmsManually(params: {
  senderId?: string;
  body: string;
  categories: Category[];
  accounts: Account[];
  rules: MerchantCategoryRule[];
}): Promise<{
  ok: boolean;
  detectedCount: number;
  duplicate: boolean;
  ignoreReason?: string;
  message: string;
}> {
  const rawBody = params.body.trim();
  if (!rawBody) {
    return {
      ok: false,
      detectedCount: 0,
      duplicate: false,
      message: 'Please paste a bank transaction SMS message.',
    };
  }

  const parsed = parseBankSms(
    {
      senderId: params.senderId?.trim() || 'MANUAL',
      body: rawBody,
      timestampMs: Date.now(),
    },
    {
      categories: params.categories,
      accounts: params.accounts,
      rules: params.rules,
    }
  );

  if (!parsed.isFinancialTransaction) {
    return {
      ok: false,
      detectedCount: 0,
      duplicate: false,
      ignoreReason: parsed.ignoreReason,
      message:
        parsed.ignoreReason === 'ignored_otp'
          ? 'Ignored: OTP/verification messages are never imported.'
          : parsed.ignoreReason === 'ignored_failed'
          ? 'Ignored: Failed or declined transactions are excluded.'
          : parsed.ignoreReason === 'ignored_balance'
          ? 'Ignored: Balance enquiries without a transaction are excluded.'
          : parsed.ignoreReason === 'ignored_promo'
          ? 'Ignored: Promotional SMS messages are excluded.'
          : 'No bank transaction details were detected in this message.',
    };
  }

  const res = await dbRecordProcessedSms(
    {
      dedupKey: parsed.dedupKey,
      smsMessageId: null,
      senderId: parsed.senderId,
      referenceNumber: parsed.referenceNumber,
      amount: parsed.amount,
      transactionDate: parsed.transactionDate,
      accountSuffix: parsed.accountSuffix,
      outcome: 'detected',
    },
    {
      dedupKey: parsed.dedupKey,
      smsMessageId: null,
      senderId: parsed.senderId,
      referenceNumber: parsed.referenceNumber,
      amount: parsed.amount,
      currency: parsed.currency,
      classification: parsed.classification,
      merchant: parsed.merchant,
      bankName: parsed.bankName,
      accountSuffix: parsed.accountSuffix,
      suggestedCategoryId: parsed.suggestedCategoryId,
      suggestedAccountId: parsed.suggestedAccountId,
      transactionDate: parsed.transactionDate,
      transactionTime: parsed.transactionTime,
      detectionSource: 'Manual SMS Import',
      confidence: parsed.confidence,
      status: 'pending',
      confirmedTransactionId: null,
      notes: parsed.notes,
    }
  );

  if (res.duplicate) {
    return {
      ok: true,
      detectedCount: 0,
      duplicate: true,
      message: 'Duplicate SMS detected — already processed earlier.',
    };
  }

  return {
    ok: true,
    detectedCount: 1,
    duplicate: false,
    message: `Detected ${parsed.classification.toUpperCase()} of ${parsed.currency} ${parsed.amount} (${parsed.merchant}). Review & confirm below.`,
  };
}
