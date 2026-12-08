import { getDb } from '@/db/database';
import {
  DetectedTransaction,
  MerchantCategoryRule,
  SmsDetectionSettings,
  SmsImportPeriod,
  SmsProcessingRecord,
  Transaction,
} from '@/types/finance';
import { generateId } from '@/utils/format';

export const DEFAULT_SMS_SETTINGS: SmsDetectionSettings = {
  enabled: false,
  importPeriod: 'new_only',
  customStartDate: null,
  customEndDate: null,
  lastScanAt: null,
  lastScanStatus: null,
  autoScanOnOpen: true,
  updatedAt: new Date().toISOString(),
};

export async function dbLoadSmsState(): Promise<{
  smsSettings: SmsDetectionSettings;
  detectedTransactions: DetectedTransaction[];
  merchantCategoryRules: MerchantCategoryRule[];
}> {
  const db = await getDb();

  const settingsRow = await db.getFirstAsync<Record<string, any>>(
    `SELECT * FROM sms_detection_settings WHERE id = 1`
  );

  const smsSettings: SmsDetectionSettings = settingsRow
    ? {
        enabled: Boolean(settingsRow.enabled),
        importPeriod: (settingsRow.import_period as SmsImportPeriod) || 'new_only',
        customStartDate: settingsRow.custom_start_date ?? null,
        customEndDate: settingsRow.custom_end_date ?? null,
        lastScanAt: settingsRow.last_scan_at ?? null,
        lastScanStatus: settingsRow.last_scan_status ?? null,
        autoScanOnOpen: settingsRow.auto_scan_on_open !== 0,
        updatedAt: settingsRow.updated_at,
      }
    : DEFAULT_SMS_SETTINGS;

  const detRows = await db.getAllAsync<Record<string, any>>(
    `SELECT * FROM detected_transactions
     WHERE status = 'pending'
     ORDER BY transaction_date DESC, transaction_time DESC, created_at DESC`
  );

  const ruleRows = await db.getAllAsync<Record<string, any>>(
    `SELECT * FROM merchant_category_rules ORDER BY assign_count DESC, updated_at DESC`
  );

  return {
    smsSettings,
    detectedTransactions: detRows.map((r) => ({
      id: r.id,
      dedupKey: r.dedup_key,
      smsMessageId: r.sms_message_id ?? null,
      senderId: r.sender_id,
      referenceNumber: r.reference_number ?? null,
      amount: Number(r.amount),
      currency: r.currency || 'INR',
      classification: r.classification,
      merchant: r.merchant,
      bankName: r.bank_name ?? null,
      accountSuffix: r.account_suffix ?? null,
      suggestedCategoryId: r.suggested_category_id,
      suggestedAccountId: r.suggested_account_id ?? null,
      transactionDate: r.transaction_date,
      transactionTime: r.transaction_time,
      detectionSource: r.detection_source || 'Bank SMS',
      confidence: r.confidence || 'medium',
      status: r.status || 'pending',
      confirmedTransactionId: r.confirmed_transaction_id ?? null,
      notes: r.notes ?? '',
      createdAt: r.created_at,
    })),
    merchantCategoryRules: ruleRows.map((r) => ({
      id: r.id,
      merchantKey: r.merchant_key,
      merchantDisplay: r.merchant_display,
      categoryId: r.category_id,
      assignCount: Number(r.assign_count),
      isConfirmedRule: Boolean(r.is_confirmed_rule),
      updatedAt: r.updated_at,
    })),
  };
}

export async function dbUpdateSmsSettings(
  patch: Partial<SmsDetectionSettings>
): Promise<SmsDetectionSettings> {
  const db = await getDb();
  const current = (await dbLoadSmsState()).smsSettings;
  const next: SmsDetectionSettings = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };

  await db.runAsync(
    `INSERT INTO sms_detection_settings (
       id, enabled, import_period, custom_start_date, custom_end_date,
       last_scan_at, last_scan_status, auto_scan_on_open, updated_at
     ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       enabled = excluded.enabled,
       import_period = excluded.import_period,
       custom_start_date = excluded.custom_start_date,
       custom_end_date = excluded.custom_end_date,
       last_scan_at = excluded.last_scan_at,
       last_scan_status = excluded.last_scan_status,
       auto_scan_on_open = excluded.auto_scan_on_open,
       updated_at = excluded.updated_at`,
    [
      next.enabled ? 1 : 0,
      next.importPeriod,
      next.customStartDate,
      next.customEndDate,
      next.lastScanAt,
      next.lastScanStatus,
      next.autoScanOnOpen ? 1 : 0,
      next.updatedAt,
    ]
  );

  return next;
}

export async function dbIsDuplicateSms(params: {
  dedupKey: string;
  smsMessageId?: string | null;
  referenceNumber?: string | null;
  amount?: number | null;
  transactionDate?: string | null;
  accountSuffix?: string | null;
  senderId?: string | null;
}): Promise<boolean> {
  const db = await getDb();

  const byKey = await db.getFirstAsync<{ id: string }>(
    `SELECT id FROM sms_processing_records WHERE dedup_key = ?`,
    [params.dedupKey]
  );
  if (byKey) return true;

  if (params.smsMessageId) {
    const byMsgId = await db.getFirstAsync<{ id: string }>(
      `SELECT id FROM sms_processing_records WHERE sms_message_id = ?`,
      [params.smsMessageId]
    );
    if (byMsgId) return true;
  }

  if (params.referenceNumber) {
    const byRef = await db.getFirstAsync<{ id: string }>(
      `SELECT id FROM sms_processing_records WHERE reference_number = ?`,
      [params.referenceNumber]
    );
    if (byRef) return true;
  }

  if (
    params.amount !== null &&
    params.amount !== undefined &&
    params.amount > 0 &&
    params.transactionDate &&
    params.accountSuffix &&
    params.senderId
  ) {
    const byComposite = await db.getFirstAsync<{ id: string }>(
      `SELECT id FROM sms_processing_records
       WHERE amount = ? AND transaction_date = ? AND account_suffix = ? AND sender_id = ?`,
      [params.amount, params.transactionDate, params.accountSuffix, params.senderId]
    );
    if (byComposite) return true;
  }

  return false;
}

export async function dbRecordProcessedSms(
  record: Omit<SmsProcessingRecord, 'id' | 'processedAt'>,
  detected?: Omit<DetectedTransaction, 'id' | 'createdAt'> | null
): Promise<{ inserted: boolean; duplicate: boolean }> {
  const duplicate = await dbIsDuplicateSms({
    dedupKey: record.dedupKey,
    smsMessageId: record.smsMessageId,
    referenceNumber: record.referenceNumber,
    amount: record.amount,
    transactionDate: record.transactionDate,
    accountSuffix: record.accountSuffix,
    senderId: record.senderId,
  });

  if (duplicate) {
    return { inserted: false, duplicate: true };
  }

  const db = await getDb();
  const nowIso = new Date().toISOString();

  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `INSERT INTO sms_processing_records (
         id, dedup_key, sms_message_id, sender_id, reference_number,
         amount, transaction_date, account_suffix, outcome, processed_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        generateId('smsrec'),
        record.dedupKey,
        record.smsMessageId,
        record.senderId,
        record.referenceNumber,
        record.amount,
        record.transactionDate,
        record.accountSuffix,
        record.outcome,
        nowIso,
      ]
    );

    if (detected) {
      await txn.runAsync(
        `INSERT INTO detected_transactions (
           id, dedup_key, sms_message_id, sender_id, reference_number,
           amount, currency, classification, merchant, bank_name, account_suffix,
           suggested_category_id, suggested_account_id, transaction_date, transaction_time,
           detection_source, confidence, status, confirmed_transaction_id, notes, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          generateId('det'),
          detected.dedupKey,
          detected.smsMessageId,
          detected.senderId,
          detected.referenceNumber,
          detected.amount,
          detected.currency,
          detected.classification,
          detected.merchant,
          detected.bankName,
          detected.accountSuffix,
          detected.suggestedCategoryId,
          detected.suggestedAccountId,
          detected.transactionDate,
          detected.transactionTime,
          detected.detectionSource,
          detected.confidence,
          detected.status,
          detected.confirmedTransactionId,
          detected.notes,
          nowIso,
        ]
      );
    }
  });

  return { inserted: Boolean(detected), duplicate: false };
}

export async function dbUpdateDetectedTransaction(item: DetectedTransaction) {
  const db = await getDb();
  await db.runAsync(
    `UPDATE detected_transactions
     SET amount = ?, classification = ?, merchant = ?, bank_name = ?, account_suffix = ?,
         suggested_category_id = ?, suggested_account_id = ?, transaction_date = ?,
         transaction_time = ?, status = ?, confirmed_transaction_id = ?, notes = ?
     WHERE id = ?`,
    [
      item.amount,
      item.classification,
      item.merchant,
      item.bankName,
      item.accountSuffix,
      item.suggestedCategoryId,
      item.suggestedAccountId,
      item.transactionDate,
      item.transactionTime,
      item.status,
      item.confirmedTransactionId,
      item.notes,
      item.id,
    ]
  );
}

export async function dbMarkDetectedStatus(
  id: string,
  status: 'confirmed' | 'ignored' | 'deleted',
  confirmedTransactionId: string | null = null
) {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const row = await txn.getFirstAsync<{ dedup_key: string }>(
      `SELECT dedup_key FROM detected_transactions WHERE id = ?`,
      [id]
    );
    if (status === 'deleted') {
      await txn.runAsync(`DELETE FROM detected_transactions WHERE id = ?`, [id]);
    } else {
      await txn.runAsync(
        `UPDATE detected_transactions
         SET status = ?, confirmed_transaction_id = COALESCE(?, confirmed_transaction_id)
         WHERE id = ?`,
        [status, confirmedTransactionId, id]
      );
    }
    if (row?.dedup_key) {
      await txn.runAsync(
        `UPDATE sms_processing_records SET outcome = ? WHERE dedup_key = ?`,
        [status === 'confirmed' ? 'confirmed' : 'dismissed', row.dedup_key]
      );
    }
  });
}

export function normalizeMerchantKey(merchant: string): string {
  return merchant
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
}

export async function dbLearnMerchantCategoryRule(
  merchantDisplay: string,
  categoryId: string,
  explicitUserSelection: boolean
) {
  const merchantKey = normalizeMerchantKey(merchantDisplay);
  if (!merchantKey || merchantKey.length < 2) return;

  const db = await getDb();
  const nowIso = new Date().toISOString();
  const existing = await db.getFirstAsync<Record<string, any>>(
    `SELECT * FROM merchant_category_rules WHERE merchant_key = ?`,
    [merchantKey]
  );

  if (!existing) {
    await db.runAsync(
      `INSERT INTO merchant_category_rules (
         id, merchant_key, merchant_display, category_id, assign_count, is_confirmed_rule, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        generateId('mcr'),
        merchantKey,
        merchantDisplay.trim(),
        categoryId,
        1,
        explicitUserSelection ? 0 : 0,
        nowIso,
      ]
    );
    return;
  }

  if (existing.category_id === categoryId) {
    const nextCount = Number(existing.assign_count) + 1;
    const confirmed = nextCount >= 2 ? 1 : Number(existing.is_confirmed_rule);
    await db.runAsync(
      `UPDATE merchant_category_rules
       SET assign_count = ?, is_confirmed_rule = ?, updated_at = ?
       WHERE id = ?`,
      [nextCount, confirmed, nowIso, existing.id]
    );
  } else if (explicitUserSelection) {
    // User explicitly changed category; reset count to 1 for the new preference
    await db.runAsync(
      `UPDATE merchant_category_rules
       SET category_id = ?, assign_count = 1, is_confirmed_rule = 0, merchant_display = ?, updated_at = ?
       WHERE id = ?`,
      [categoryId, merchantDisplay.trim(), nowIso, existing.id]
    );
  }
}

export async function dbClearSmsProcessingData() {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.execAsync(`
      DELETE FROM detected_transactions WHERE status != 'confirmed';
      DELETE FROM sms_processing_records;
    `);
  });
}

export async function dbCheckTransactionDuplicateForConfirm(
  txnLike: Pick<Transaction, 'amount' | 'date' | 'title'>
): Promise<boolean> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ id: string }>(
    `SELECT id FROM transactions WHERE amount = ? AND date = ? AND LOWER(title) = LOWER(?) LIMIT 1`,
    [txnLike.amount, txnLike.date, txnLike.title]
  );
  return Boolean(row);
}
