// Studio expenses live in iCount; the `expenses` Edge Function (owner only)
// talks to iCount for the app.
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { supabase } from './supabase';

export interface Expense {
  id: number;
  date: string;          // YYYY-MM-DD
  supplier: string;
  typeId: number;
  doctype: string;
  docnum: string;
  total: number;
  paid: boolean | null;
  draft: boolean;
}

export interface ExpenseOptions {
  types: { id: number; name: string }[];
  doctypes: { doctype: string; title: string }[];
  suppliers: { id: number; name: string }[];
}

/** A receipt photo or PDF, ready to send to iCount. */
export interface ReceiptImage {
  base64: string;
  mimeType: string;
  uri: string;
  kind: 'image' | 'pdf';
  name?: string;
}

/** iCount and the Edge Function body limit: keep attachments under this size. */
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

export interface NewExpense {
  supplierId?: number;
  supplierName?: string;
  expenseTypeId: number;
  doctype?: string;
  docnum?: string;
  total: number;
  noVat: boolean;
  date: string;          // YYYY-MM-DD
  paid: boolean;
  /** Receipt from a VAT-exempt supplier (קבלה מעוסק פטור) */
  supplierExempt?: boolean;
  comment?: string;
  image?: ReceiptImage;
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('expenses', { body });
  if (error || data?.error) throw new Error(data?.error ?? error?.message ?? 'failed');
  return data as T;
}

export const fetchExpenseOptions = () => call<ExpenseOptions>({ action: 'options' });

// Expense types live in iCount; these change them there.
export const addExpenseType = (name: string) => call({ action: 'type_add', name });

/** Thrown when a supplier with that name already exists in iCount. */
export class SupplierExists extends Error {
  constructor(public supplier: { id: number; name: string }) { super('supplier_exists'); }
}

/** Adds a supplier in iCount; throws SupplierExists if the name is taken. */
export async function addSupplier(s: { name: string; vatId?: string; email?: string }): Promise<{ id: number; name: string }> {
  const res = await call<{ id: number; name: string; existed?: boolean }>({ action: 'supplier_add', ...s });
  if (res.existed) throw new SupplierExists({ id: res.id, name: res.name });
  return { id: res.id, name: res.name };
}
export const renameExpenseType = (id: number, name: string) => call({ action: 'type_rename', id, name });
export const deleteExpenseType = (id: number) => call({ action: 'type_delete', id });

export async function fetchExpenses(month: string): Promise<Expense[]> {
  return (await call<{ expenses: Expense[] }>({ action: 'list', month })).expenses;
}

/** iCount reads the receipt into a draft expense; returns its id for review. */
export async function scanReceipt(image: ReceiptImage): Promise<number> {
  const res = await call<{ expenseId: number | null }>({ action: 'scan', image: { base64: image.base64, mimeType: image.mimeType } });
  if (!res.expenseId) throw new Error('scan_failed');
  return res.expenseId;
}

/** What iCount read from a scanned receipt (empty fields when it couldn't read them). */
export interface ScannedDraft {
  id: number;
  ready: boolean;
  supplierId: number | null;
  expenseTypeId: number | null;
  doctype: string | null;
  docnum: string;
  total: number | null;
  noVat: boolean;
  date: string | null;
  paid: boolean;
  supplierExempt: boolean;
  isDraft: boolean;
}

export const fetchScannedDraft = (id: number) => call<ScannedDraft>({ action: 'scan_info', id });

/** Saves the reviewed values on the scanned expense and finalizes it. */
export async function confirmScanned(id: number, e: Omit<NewExpense, 'image'>): Promise<void> {
  await call({ action: 'scan_confirm', id, ...e });
}

/** Deletes a scanned draft that wasn't kept. False if it was no longer a draft. */
export async function discardScanned(id: number): Promise<boolean> {
  return (await call<{ deleted: boolean }>({ action: 'scan_discard', id })).deleted;
}

export async function createExpense(e: NewExpense): Promise<void> {
  const { image, ...rest } = e;
  await call({
    action: 'create',
    ...rest,
    ...(image ? { image: { base64: image.base64, mimeType: image.mimeType } } : {}),
  });
}

async function fileToBase64(uri: string): Promise<string> {
  const blob = await (await fetch(uri)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export class AttachmentTooLarge extends Error {}

/**
 * Camera photo, gallery photo or PDF of a receipt, as base64.
 * Null when cancelled or not allowed; throws AttachmentTooLarge over the limit.
 */
export async function pickReceipt(source: 'camera' | 'gallery' | 'pdf'): Promise<ReceiptImage | null> {
  if (source === 'pdf') {
    const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    const doc = res.canceled ? null : res.assets[0];
    if (!doc) return null;
    if (doc.size && doc.size > MAX_ATTACHMENT_BYTES) throw new AttachmentTooLarge();
    return { base64: await fileToBase64(doc.uri), mimeType: 'application/pdf', uri: doc.uri, kind: 'pdf', name: doc.name };
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, base64: true };
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return null;
  }
  const result = source === 'camera'
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets[0];
  if (!asset?.base64) return null;
  if (asset.base64.length * 0.75 > MAX_ATTACHMENT_BYTES) throw new AttachmentTooLarge();
  return { base64: asset.base64, mimeType: asset.mimeType ?? 'image/jpeg', uri: asset.uri, kind: 'image', name: asset.fileName ?? undefined };
}

/** 'YYYY-MM' for a date, in local time. */
export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** 'YYYY-MM-DD' for a date, in local time. */
export function dayKey(d: Date): string {
  return `${monthKey(d)}-${String(d.getDate()).padStart(2, '0')}`;
}
