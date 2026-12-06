// Monthly income and expense reports, read live from iCount by the `reports`
// Edge Function (owner only). Files are .xlsx, shared with the system share
// sheet (save to Files / Drive, WhatsApp, email…).
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { supabase } from './supabase';

export interface IncomeRow {
  date: string;
  doctype: string;
  doctypeName: string;
  docnum: string;
  client: string;
  description: string;
  total: number;
  method: string;
  status: 'ok' | 'cancelled' | 'cancellation';
  url: string | null;
}

export interface ExpenseReportRow {
  date: string;
  supplier: string;
  type: string;
  doctype: string;
  docnum: string;
  total: number;
  paid: boolean;
  draft: boolean;
}

export type ReportKind = 'income' | 'expenses';

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('reports', { body });
  if (error || data?.error) throw new Error(data?.error ?? error?.message ?? 'failed');
  return data as T;
}

export const fetchMonthReport = (month: string) =>
  call<{ income: IncomeRow[]; expenses: ExpenseReportRow[] }>({ action: 'month', month });

/** The report as a spreadsheet-style HTML page, for the in-app preview. */
export const fetchReportPreview = async (month: string, kind: ReportKind) =>
  (await call<{ html: string }>({ action: 'preview', month, kind })).html;

/** Builds the .xlsx for one report and opens the share sheet. False if sharing isn't available. */
export async function shareReport(month: string, kind: ReportKind): Promise<boolean> {
  const { filename, base64 } = await call<{ filename: string; base64: string }>({ action: 'file', month, kind });
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  file.write(base64, { encoding: 'base64' });
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    UTI: 'org.openxmlformats.spreadsheetml.sheet',
    dialogTitle: filename,
  });
  return true;
}
