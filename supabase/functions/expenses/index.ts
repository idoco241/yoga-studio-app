// Studio expenses, stored in iCount. Owner only.
// POST { action, ... } with the user's JWT.
//
//   options              → expense types, supplier document types, suppliers
//   list   { month }     → that month's expenses from iCount ('YYYY-MM'),
//                          including ones entered directly in iCount
//   scan   { image }     → iCount reads the receipt photo and creates the expense
//   create { ... }       → expense typed by hand (optional photo attached)
//
// image = { base64, mimeType }
import { icount, icountUpload } from '../_shared/icount.ts';
import { adminClient, corsHeaders, getCaller, json } from '../_shared/auth.ts';

type Image = { base64: string; mimeType?: string };

function toBlob(img: Image): { blob: Blob; name: string } {
  const bytes = Uint8Array.from(atob(img.base64), (c) => c.charCodeAt(0));
  const type = img.mimeType || 'image/jpeg';
  const ext = type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
  return { blob: new Blob([bytes], { type }), name: `receipt.${ext}` };
}

function monthRange(month: string): { start: string; end: string } {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) throw new Error('bad_month');
  const y = Number(m[1]), mo = Number(m[2]);
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return { start: `${m[1]}-${m[2]}-01`, end: `${m[1]}-${m[2]}-${String(last).padStart(2, '0')}` };
}

// deno-lint-ignore no-explicit-any
function values(obj: any): any[] {
  if (!obj) return [];
  return Array.isArray(obj) ? obj : Object.values(obj);
}

async function findOrAddSupplier(name: string): Promise<number> {
  const list = await icount('supplier', 'get_list', { supplier_name: name, list_type: 'array', detail_level: 0 });
  const match = values(list.suppliers).find((s) => String(s.supplier_name).trim() === name);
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const admin = adminClient();
  const caller = await getCaller(req, admin);
  if (!caller) return json({ error: 'not_authenticated' }, 401);
  if (caller.role !== 'owner') return json({ error: 'not_authorized' }, 403);

  // deno-lint-ignore no-explicit-any
  const body: any = await req.json().catch(() => ({}));

  try {
    switch (body.action) {
      case 'options': {
        const [types, doctypes, suppliers] = await Promise.all([
          icount('expense_type', 'get_list', { list_type: 'array' }),
          icount('expense', 'doctypes', { list_type: 'array' }),
          icount('supplier', 'get_list', { list_type: 'array', detail_level: 0, sort_field: 'supplier_name' }),
        ]);
        return json({
          types: values(types.expense_types).map((t) => ({ id: Number(t.expense_type_id), name: t.expense_type_name })),
          doctypes: values(doctypes.expense_doctypes).map((d) =>
            typeof d === 'string' ? { doctype: d, title: d } : { doctype: d.doctype, title: d.title }),
          suppliers: values(suppliers.suppliers).map((s) => ({ id: Number(s.supplier_id), name: s.supplier_name })),
        });
      }

      case 'list': {
        const { start, end } = monthRange(String(body.month));
        let rows: unknown[] = [];
        try {
          const res = await icount('expense', 'search', {
            start_date: start, end_date: end,
            get_supplier_name: true, get_total_paid: true,
            sort_field: 'invoice_date', sort_order: 'DESC', limit: 500,
          });
          rows = values(res.results_list);
        } catch (e) {
          // iCount answers "no results" with an error
          if (!String((e as Error).message).includes('no_results')) throw e;
        }
        // deno-lint-ignore no-explicit-any
        const expenses = rows.map((r: any) => ({
          id: Number(r.expense_id),
          date: r.invoice_date ?? r.expense_date,
          supplier: r.supplier_name ?? '',
          typeId: Number(r.expense_type_id),
          doctype: r.expense_doctype ?? '',
          docnum: r.expense_docnum ?? '',
          total: Number(r.expense_sum ?? 0),
          paid: r.total_paid != null ? Number(r.total_paid) >= Number(r.expense_sum ?? 0) : null,
          draft: r.is_draft === true || r.is_draft === 1 || r.is_draft === '1',
        }));
        return json({ expenses });
      }

      case 'scan': {
        if (!body.image?.base64) return json({ error: 'missing_image' }, 400);
        const res = await icountUpload('expense', 'scan', {}, { field: 'scan', ...toBlob(body.image) });
        return json({ expenseId: res.expense_id ? Number(res.expense_id) : null });
      }

      case 'create': {
        const expenseId = await createExpense(body);
        return json({ expenseId });
      }

      default:
        return json({ error: 'unknown_action' }, 400);
    }
  } catch (e) {
    console.error('expenses', body.action, e);
    return json({ error: (e as Error).message }, 502);
  }
});
