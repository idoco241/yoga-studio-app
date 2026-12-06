// Shared iCount expense helpers (expenses + instructor-pay functions).
import { icount, icountUpload } from './icount.ts';

export type Image = { base64: string; mimeType?: string };

export function toBlob(img: Image): { blob: Blob; name: string } {
  const bytes = Uint8Array.from(atob(img.base64), (c) => c.charCodeAt(0));
  const type = img.mimeType || 'image/jpeg';
  const ext = type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
  return { blob: new Blob([bytes], { type }), name: `receipt.${ext}` };
}

export function monthRange(month: string): { start: string; end: string } {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) throw new Error('bad_month');
  const y = Number(m[1]), mo = Number(m[2]);
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return { start: `${m[1]}-${m[2]}-01`, end: `${m[1]}-${m[2]}-${String(last).padStart(2, '0')}` };
}

// deno-lint-ignore no-explicit-any
export function values(obj: any): any[] {
  if (!obj) return [];
  return Array.isArray(obj) ? obj : Object.values(obj);
}

/** iCount reports an empty search as an error; treat it as an empty list. */
// deno-lint-ignore no-explicit-any
export async function listOrEmpty(module: string, method: string, body: Record<string, unknown>, key: string): Promise<any[]> {
  try {
    return values((await icount(module, method, body))[key]);
  } catch (e) {
    if (/no_results|not_found/.test(String((e as Error).message))) return [];
    throw e;
  }
}

export async function findOrAddSupplier(name: string): Promise<number> {
  if (!name) throw new Error('missing_supplier_name');
  const list = await listOrEmpty('supplier', 'get_list', { supplier_name: name, list_type: 'array', detail_level: 0 }, 'suppliers');
  const match = list.find((s) => String(s.supplier_name).trim().toLowerCase() === name.toLowerCase());
  if (match) return Number(match.supplier_id);
  const added = await icount('supplier', 'add', { supplier_name: name });
  return Number(added.supplier_id);
}

/** The iCount fields for an expense typed (or reviewed) in the app. */
// deno-lint-ignore no-explicit-any
async function expenseFields(input: any) {
  const supplierId = input.supplierId ? Number(input.supplierId) : await findOrAddSupplier(String(input.supplierName ?? '').trim());
  if (!supplierId) throw new Error('missing_supplier');
  const total = Number(input.total);
  if (!(total > 0)) throw new Error('missing_sum');
  // iCount requires these too (expense/create)
  if (!(Number(input.expenseTypeId) > 0)) throw new Error('missing_expense_type_id');
  if (!String(input.doctype ?? '').trim()) throw new Error('missing_expense_doctype');
  if (!String(input.docnum ?? '').trim()) throw new Error('missing_expense_docnum');
  return {
    supplier_id: supplierId,
    expense_type_id: Number(input.expenseTypeId),
    expense_doctype: String(input.doctype).trim(),
    expense_docnum: String(input.docnum).trim(),
    expense_sum: total,
    manual_no_vat: input.noVat === true,
    invoice_date: input.date,
    expense_date: input.date,
    expense_paid: input.paid !== false,
    expense_paid_date: input.paid !== false ? input.date : undefined,
    expense_supplier_exempt: input.supplierExempt === true ? true : undefined,
    comment: input.comment || undefined,
  };
}

// deno-lint-ignore no-explicit-any
export async function createExpense(input: any): Promise<number> {
  const fields = await expenseFields(input);
  const res = input.image
    ? await icountUpload('expense', 'create', fields, { field: 'scan', ...toBlob(input.image) })
    : await icount('expense', 'create', {
      ...fields,
      // A reviewed scan: attach the file already uploaded to iCount's OCR
      ...(Number(input.fileId) > 0 ? { file_id: Number(input.fileId) } : {}),
    });
  return Number(res.expense_id);
}


// ── Scanned receipts ─────────────────────────────────────────────────────────
// iCount's OCR service reads the file WITHOUT creating an expense. The app
// shows the result for review; only Save creates the expense (createExpense
// with fileId attaches the already-uploaded file).

/** 'dd/mm/yyyy', 'dd.mm.yy', 'yyyy-mm-dd' … → 'YYYY-MM-DD' (null if unreadable). */
function isoDate(v: unknown): string | null {
  const s = String(v ?? '').trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(s);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return null;
}

// deno-lint-ignore no-explicit-any
const ocrValue = (v: any): string => String((v && typeof v === 'object' ? v.value : v) ?? '').trim();

/** Uploads the receipt to iCount's OCR and returns what it read. Creates nothing. */
export async function readReceipt(img: Image) {
  const up = await icountUpload('ocr', 'send_ocr_data', {}, { field: 'file', ...toBlob(img) });
  const fileId = Number(up.file_id);
  if (!fileId) throw new Error('ocr_upload_failed');
  // deno-lint-ignore no-explicit-any
  let d: any = {};
  try {
    d = (await icount('ocr', 'get_ocr_data', { file_id: fileId })).ocr_data ?? {};
  } catch (e) {
    console.error('ocr read', e);   // unreadable: the owner fills the form in
  }
  const total = Number(ocrValue(d.totals).replace(/[^\d.-]/g, ''));
  return {
    fileId,
    read: Object.keys(d).length > 0,
    supplierId: Number(d.supplier_id) || null,
    supplierName: String(d.supplier_name ?? '').trim() || ocrValue(d.names) || null,
    expenseTypeId: Number(d.expense_type) || null,
    doctype: String(d.expense_doctype ?? '').trim() || null,
    docnum: ocrValue(d.docnums),
    total: total > 0 ? total : null,
    date: isoDate(ocrValue(d.dates)),
  };
}
