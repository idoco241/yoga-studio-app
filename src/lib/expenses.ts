// Studio expenses live in iCount; the `expenses` Edge Function (owner only)
// talks to iCount for the app.
import * as ImagePicker from 'expo-image-picker';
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

export interface ReceiptImage { base64: string; mimeType: string; uri: string }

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
  comment?: string;
  image?: ReceiptImage;
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('expenses', { body });
  if (error || data?.error) throw new Error(data?.error ?? error?.message ?? 'failed');
  return data as T;
}

export const fetchExpenseOptions = () => call<ExpenseOptions>({ action: 'options' });

export async function fetchExpenses(month: string): Promise<Expense[]> {
  return (await call<{ expenses: Expense[] }>({ action: 'list', month })).expenses;
}

export async function scanReceipt(image: ReceiptImage): Promise<void> {
  await call({ action: 'scan', image: { base64: image.base64, mimeType: image.mimeType } });
}

export async function createExpense(e: NewExpense): Promise<void> {
  const { image, ...rest } = e;
  await call({
    action: 'create',
    ...rest,
    ...(image ? { image: { base64: image.base64, mimeType: image.mimeType } } : {}),
  });
}

/** Camera or gallery photo of a receipt, as base64. Null when cancelled or not allowed. */
export async function pickReceipt(source: 'camera' | 'gallery'): Promise<ReceiptImage | null> {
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
  return { base64: asset.base64, mimeType: asset.mimeType ?? 'image/jpeg', uri: asset.uri };
}

/** 'YYYY-MM' for a date, in local time. */
export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** 'YYYY-MM-DD' for a date, in local time. */
export function dayKey(d: Date): string {
  return `${monthKey(d)}-${String(d.getDate()).padStart(2, '0')}`;
}
