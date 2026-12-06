// Studio expenses, stored in iCount. Owner only.
// POST { action, ... } with the user's JWT.
//
//   options              → expense types, supplier document types, suppliers
//   list   { month }     → that month's expenses from iCount ('YYYY-MM'),
//                          including ones entered directly in iCount
//   scan   { image }     → iCount reads the receipt (photo or PDF) into a draft expense
//   scan_info    { id }       → the draft's fields, for review in the app
//   scan_confirm { id, ... }  → save the reviewed fields and take it out of draft
//   scan_discard { id }       → delete the draft (refused once it is no longer a draft)
//   create { ... }       → expense typed by hand (optional photo or PDF attached)
//   supplier_add { name, vatId?, email? } → new supplier in iCount
//                             (existed: true + the existing one if the name is taken)
//   type_add    { name }      → new expense type in iCount
//   type_rename { id, name }  → rename an expense type in iCount
//   type_delete { id }        → delete an expense type in iCount (iCount refuses
//                               types that can't be deleted)
//
// image = { base64, mimeType } — image/* or application/pdf
import { icount, icountUpload } from '../_shared/icount.ts';
import { adminClient, corsHeaders, getCaller, json } from '../_shared/auth.ts';
import {
  confirmScanned, createExpense, discardScanned, listOrEmpty, monthRange, scannedDraft, toBlob, values,
} from '../_shared/expenses.ts';

/** Every supplier in iCount (the list is paged). */
async function allSuppliers(): Promise<{ id: number; name: string }[]> {
  const PAGE = 500;
  const out: { id: number; name: string }[] = [];
  for (let offset = 0; offset < 20 * PAGE; offset += PAGE) {
    const page = await listOrEmpty('supplier', 'get_list', {
      list_type: 'array', detail_level: 0, sort_field: 'supplier_name', offset, limit: PAGE,
    }, 'suppliers');
    for (const s of page) out.push({ id: Number(s.supplier_id), name: String(s.supplier_name ?? '') });
    if (page.length < PAGE) break;
  }
  return out.filter((s) => s.id && s.name.trim());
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
          allSuppliers(),
        ]);
        return json({
          types: values(types.expense_types).map((t) => ({ id: Number(t.expense_type_id), name: t.expense_type_name })),
          doctypes: values(doctypes.expense_doctypes).map((d) =>
            typeof d === 'string' ? { doctype: d, title: d } : { doctype: d.doctype, title: d.title }),
          suppliers,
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

      // Review of a scanned receipt (see scan above)
      case 'scan_info': {
        const id = Number(body.id);
        if (!id) return json({ error: 'missing_expense_id' }, 400);
        return json(await scannedDraft(id));
      }

      case 'scan_confirm': {
        const id = Number(body.id);
        if (!id) return json({ error: 'missing_expense_id' }, 400);
        return json({ expenseId: await confirmScanned(id, body) });
      }

      case 'scan_discard': {
        const id = Number(body.id);
        if (!id) return json({ error: 'missing_expense_id' }, 400);
        return json({ deleted: await discardScanned(id) });
      }

      case 'supplier_add': {
        const name = String(body.name ?? '').trim();
        if (!name) return json({ error: 'missing_supplier_name' }, 400);
        const vatId = String(body.vatId ?? '').replace(/\D/g, '');
        const email = String(body.email ?? '').trim();
        // Same name already in iCount: use that one instead of a duplicate
        const same = (await listOrEmpty('supplier', 'get_list', { supplier_name: name, list_type: 'array', detail_level: 0 }, 'suppliers'))
          .find((s) => String(s.supplier_name).trim().toLowerCase() === name.toLowerCase());
        if (same) return json({ id: Number(same.supplier_id), name: String(same.supplier_name), existed: true });
        const added = await icount('supplier', 'add', {
          supplier_name: name,
          ...(vatId ? { vat_id: vatId } : {}),  // as text: keeps leading zeros
          ...(email ? { email } : {}),
        });
        return json({ id: Number(added.supplier_id), name });
      }

      // Expense types live in iCount: the app edits them there.
      case 'type_add': {
        const name = String(body.name ?? '').trim();
        if (!name) return json({ error: 'missing_expense_type_name' }, 400);
        // iCount requires the deductible percentages. Use the account's most
        // common setting (the accountant can adjust a type in iCount).
        const list = await icount('expense_type', 'get_list', { list_type: 'array' });
        const counts = new Map<string, number>();
        for (const ty of values(list.expense_types)) {
          if (ty.deductable_expense == null || ty.deductable_vat == null) continue;
          const key = `${Number(ty.deductable_expense)}|${Number(ty.deductable_vat)}`;
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        const common = [...counts.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? '100|100';
        const [dedExpense, dedVat] = common.split('|').map(Number);
        const res = await icount('expense_type', 'add', {
          expense_type_name: name,
          deductable_expense: dedExpense,
          deductable_vat: dedVat,
        });
        return json({ id: Number(res.expense_type_id) });
      }

      case 'type_rename': {
        const name = String(body.name ?? '').trim();
        const id = Number(body.id);
        if (!name || !id) return json({ error: 'missing_expense_type_name' }, 400);
        // update needs the deductible percentages too; keep the current ones
        const info = await icount('expense_type', 'info', { expense_type_id: String(id) });
        const cur = info.expense_type_info ?? {};
        await icount('expense_type', 'update', {
          expense_type_id: id,
          expense_type_name: name,
          ...(cur.deductable_expense != null ? { deductable_expense: Number(cur.deductable_expense) } : {}),
          ...(cur.deductable_vat != null ? { deductable_vat: Number(cur.deductable_vat) } : {}),
        });
        return json({ id });
      }

      case 'type_delete': {
        const id = Number(body.id);
        if (!id) return json({ error: 'missing_expense_type_id' }, 400);
        await icount('expense_type', 'delete', { expense_type_id: id });
        return json({ id });
      }

      default:
        return json({ error: 'unknown_action' }, 400);
    }
  } catch (e) {
    console.error('expenses', body.action, e);
    return json({ error: (e as Error).message }, 502);
  }
});
