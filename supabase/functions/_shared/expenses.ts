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
  return {
    supplier_id: supplierId,
    expense_type_id: Number(input.expenseTypeId),
    expense_doctype: input.doctype || undefined,
    expense_docnum: input.docnum || undefined,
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
    : await icount('expense', 'create', fields);
  return Number(res.expense_id);
}


// ── Scanned receipts: iCount reads the file into a draft expense; the app
//    shows it for review, then confirms (update + not draft) or discards it.

/** The draft's fields, waiting a little while iCount finishes reading the file. */
export async function scannedDraft(id: number) {
  // deno-lint-ignore no-explicit-any
  let e: any = null;
  for (let i = 0; i < 8; i++) {
    e = (await icount('expense', 'info', { expense_id: id })).expense_info ?? {};
    if (Number(e.supplier_id) > 0 || Number(e.expense_sum) > 0) break;
    await new Promise((r) => setTimeout(r, 2500));
  }
  const flag = (v: unknown) => v === true || v === 1 || v === '1';
  return {
    id,
    ready: Number(e.supplier_id) > 0 || Number(e.expense_sum) > 0,
    supplierId: Number(e.supplier_id) || null,
    expenseTypeId: Number(e.expense_type_id) || null,
    doctype: e.expense_doctype || null,
    docnum: e.expense_docnum || '',
    total: Number(e.expense_sum) || null,
    noVat: flag(e.manual_no_vat),
    date: e.invoice_date && e.invoice_date !== '0000-00-00' ? e.invoice_date : null,
    paid: e.expense_paid == null ? true : flag(e.expense_paid),
    supplierExempt: flag(e.expense_supplier_exempt),
    isDraft: flag(e.is_draft),
  };
}

/** Saves the reviewed values on the scanned expense and takes it out of draft. */
// deno-lint-ignore no-explicit-any
export async function confirmScanned(id: number, input: any): Promise<number> {
  const fields = await expenseFields(input);
  await icount('expense', 'update', { expense_id: id, ...fields, is_draft: false });
  return id;
}

/** Deletes a scanned expense the owner didn't keep — only while it is still a draft. */
export async function discardScanned(id: number): Promise<boolean> {
  const e = (await icount('expense', 'info', { expense_id: id })).expense_info ?? {};
  const draft = e.is_draft === true || e.is_draft === 1 || e.is_draft === '1';
  if (!draft) return false;
  await icount('expense', 'delete', { expense_id: id });
  return true;
}
