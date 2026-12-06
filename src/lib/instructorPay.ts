// Instructor pay: billable participants per instructor per month, the
// per-participant rates, and recording a month's payment (an iCount expense).
import { supabase } from './supabase';
import type { ReceiptImage } from './expenses';

export type LessonKind = 'group' | 'private';

export interface InstructorMonth {
  instructorId: string;
  name: string;
  role: 'owner' | 'instructor' | string;
  groupCount: number;
  privateCount: number;
  amountDue: number;
  paidAmount: number | null;
  paidAt: Date | null;
}

export interface MonthClass {
  classId: string;
  title: string;
  scheduledAt: Date;
  kind: LessonKind;
  participants: number;
  rate: number;
  amount: number;
}

/** First day of a month as 'YYYY-MM-01'. */
export const monthStart = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;

export async function fetchInstructorMonth(month: Date): Promise<InstructorMonth[]> {
  const { data, error } = await supabase.rpc('get_instructor_month', { p_month: monthStart(month) });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: any) => ({
    instructorId: r.instructor_id,
    name: r.instructor_name ?? '',
    role: r.role,
    groupCount: r.group_count,
    privateCount: r.private_count,
    amountDue: Number(r.amount_due),
    paidAmount: r.paid_amount != null ? Number(r.paid_amount) : null,
    paidAt: r.paid_at ? new Date(r.paid_at) : null,
  }));
}

export async function fetchMonthClasses(month: Date, instructorId: string): Promise<MonthClass[]> {
  const { data, error } = await supabase.rpc('get_instructor_month_classes', {
    p_month: monthStart(month), p_instructor: instructorId,
  });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: any) => ({
    classId: r.class_id,
    title: r.title,
    scheduledAt: new Date(r.scheduled_at),
    kind: r.lesson_kind,
    participants: r.participants,
    rate: Number(r.rate),
    amount: Number(r.amount),
  }));
}

/** Studio-wide rates in force today (null when never set). */
export async function fetchCurrentRates(): Promise<Record<LessonKind, number | null>> {
  const today = new Date().toLocaleDateString('en-CA');
  const { data } = await supabase
    .from('instructor_rates')
    .select('lesson_kind, amount, effective_from')
    .is('instructor_id', null)
    .lte('effective_from', today)
    .order('effective_from', { ascending: false });
  const pick = (k: LessonKind) => {
    const row = (data ?? []).find((r: any) => r.lesson_kind === k);
    return row ? Number(row.amount) : null;
  };
  return { group: pick('group'), private: pick('private') };
}

/** New studio-wide rate from today on; earlier classes keep the old one. */
export async function setRate(kind: LessonKind, amount: number): Promise<void> {
  const today = new Date().toLocaleDateString('en-CA');
  const { error } = await supabase.from('instructor_rates').upsert(
    { instructor_id: null, lesson_kind: kind, amount, effective_from: today },
    { onConflict: 'instructor_id,lesson_kind,effective_from' },
  );
  if (error) throw new Error(error.message);
}

export interface RecordPayment {
  instructorId: string;
  month: Date;
  amountPaid: number;
  expenseTypeId: number;
  doctype?: string;
  docnum?: string;
  noVat: boolean;
  image?: ReceiptImage;
  /** Scanned receipt already uploaded to iCount (expenses → scan) */
  fileId?: number;
}

export async function recordPayment(p: RecordPayment): Promise<void> {
  const { data, error } = await supabase.functions.invoke('instructor-pay', {
    body: {
      action: 'record',
      instructorId: p.instructorId,
      month: monthStart(p.month).slice(0, 7),
      amountPaid: p.amountPaid,
      expenseTypeId: p.expenseTypeId,
      doctype: p.doctype,
      docnum: p.docnum,
      noVat: p.noVat,
      ...(p.image ? { image: { base64: p.image.base64, mimeType: p.image.mimeType } } : {}),
      ...(p.fileId ? { fileId: p.fileId } : {}),
    },
  });
  if (error || data?.error) throw new Error(data?.error ?? error?.message ?? 'failed');
}

/** Links a (new) instructor to an iCount supplier card. Best effort. */
export async function linkInstructorSupplier(instructorId: string): Promise<void> {
  await supabase.functions.invoke('instructor-pay', { body: { action: 'link', instructorId } });
}

export const money = (n: number) => `₪${n.toLocaleString('he-IL', { maximumFractionDigits: 2 })}`;

/** 'YYYY-MM' → first day of that month (local). */
export function parseMonth(s: string | undefined): Date {
  const m = /^(\d{4})-(\d{2})$/.exec(s ?? '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, 1) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
}
