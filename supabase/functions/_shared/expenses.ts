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

// deno-lint-ignore no-explicit-any
export async function createExpense(input: any): Promise<number> {
  const supplierId = input.supplierId ? Number(input.supplierId) : await findOrAddSupplier(String(input.supplierName ?? '').trim());
  if (!supplierId) throw new Error('missing_supplier');
  const total = Number(input.total);
  if (!(total > 0)) throw new Error('missing_sum');
  const fields = {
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
    comment: input.comment || undefined,
  };
  const res = input.image
    ? await icountUpload('expense', 'create', fields, { field: 'scan', ...toBlob(input.image) })
    : await icount('expense', 'create', fields);
  return Number(res.expense_id);
}

