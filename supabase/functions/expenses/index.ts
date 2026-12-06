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
import { createExpense, monthRange, toBlob, values } from '../_shared/expenses.ts';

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
