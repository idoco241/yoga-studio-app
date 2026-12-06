// Studio expenses live in iCount; the `expenses` Edge Function (owner only)
// talks to iCount for the app.
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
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
  /** File already uploaded by scanReceipt; attached instead of image */
  fileId?: number;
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
export const renameSupplier = (id: number, name: string) => call({ action: 'supplier_rename', id, name });
export const deleteSupplier = (id: number) => call({ action: 'supplier_delete', id });
export const renameExpenseType = (id: number, name: string) => call({ action: 'type_rename', id, name });
export const deleteExpenseType = (id: number) => call({ action: 'type_delete', id });

export async function fetchExpenses(month: string): Promise<Expense[]> {
  return (await call<{ expenses: Expense[] }>({ action: 'list', month })).expenses;
}

/** What iCount's OCR read from a receipt. Nothing is saved in iCount yet. */
export interface ScannedReceipt {
  fileId: number;        // the uploaded file; passed to createExpense on Save
  read: boolean;
  supplierId: number | null;
  supplierName: string | null;
  expenseTypeId: number | null;
  doctype: string | null;
  docnum: string;
  total: number | null;
  date: string | null;   // YYYY-MM-DD
}

export const scanReceipt = (image: ReceiptImage) =>
  call<ScannedReceipt>({ action: 'scan', image: { base64: image.base64, mimeType: image.mimeType } });

export async function createExpense(e: NewExpense): Promise<void> {
  const { image, ...rest } = e;
  await call({
    action: 'create',
    ...rest,
    ...(image ? { image: { base64: image.base64, mimeType: image.mimeType } } : {}),
  });
}

/** Reads a local file natively (no huge string crossing the JS bridge from the picker). */
async function readLocalFile(uri: string): Promise<{ base64: string; size: number }> {
  const f = new File(uri);
  const size = f.size ?? 0;
  if (size > MAX_ATTACHMENT_BYTES) throw new AttachmentTooLarge();
  return { base64: await f.base64(), size };
}

export class AttachmentTooLarge extends Error {}
export class CameraPermissionDenied extends Error {}

/**
 * Camera photo, gallery photo or PDF of a receipt, as base64.
 * Null when cancelled or not allowed; throws AttachmentTooLarge over the limit.
 */
// One picker at a time: a second tap while the camera opens can leave it stuck
let picking = false;

export async function pickReceipt(source: 'camera' | 'gallery' | 'pdf'): Promise<ReceiptImage | null> {
  if (picking) return null;
  picking = true;
  try {
    if (source === 'pdf') {
      const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
      const doc = res.canceled ? null : res.assets[0];
      if (!doc) return null;
      if (doc.size && doc.size > MAX_ATTACHMENT_BYTES) throw new AttachmentTooLarge();
      const { base64 } = await readLocalFile(doc.uri);
      return { base64, mimeType: 'application/pdf', uri: doc.uri, kind: 'pdf', name: doc.name };
    }
    // No base64 from the picker: on a full-size camera photo it freezes the
    // camera screen while the picture is encoded. The file is read afterwards.
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.5, exif: false };
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) throw new CameraPermissionDenied();
    }
    const result = source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? null : result.assets[0];
    if (!asset?.uri) return null;
    const { base64 } = await readLocalFile(asset.uri);
    return { base64, mimeType: asset.mimeType ?? 'image/jpeg', uri: asset.uri, kind: 'image', name: asset.fileName ?? undefined };
  } finally {
    picking = false;
  }
}

/** 'YYYY-MM' for a date, in local time. */
export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** 'YYYY-MM-DD' for a date, in local time. */
export function dayKey(d: Date): string {
  return `${monthKey(d)}-${String(d.getDate()).padStart(2, '0')}`;
}
