// Instructor pay, owner only. POST { action, ... } with the user's JWT.
//
//   link   { instructorId }   → make sure the instructor is a supplier in iCount
//                               (stored in profiles.icount_supplier_id)
//   record { instructorId, month: 'YYYY-MM', amountPaid, expenseTypeId,
//            doctype?, docnum?, noVat?, image?, fileId? }
//                             (fileId: a receipt already read by expenses → scan)
//                             → records the month's payment as an iCount expense
//                               under the instructor's supplier card, then saves
//                               it in instructor_payouts (one per instructor/month)
import { icount } from '../_shared/icount.ts';
import { adminClient, corsHeaders, getCaller, json } from '../_shared/auth.ts';
import { createExpense, listOrEmpty } from '../_shared/expenses.ts';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

async function ensureSupplier(admin: SupabaseClient, instructorId: string): Promise<{ supplierId: number; name: string }> {
  const { data: p } = await admin
    .from('profiles').select('display_name, role, icount_supplier_id').eq('id', instructorId).single();
  if (!p || !['instructor', 'owner'].includes(p.role)) throw new Error('not_an_instructor');
  const name = (p.display_name ?? '').trim();
  if (p.icount_supplier_id) return { supplierId: p.icount_supplier_id, name };

  const { data: u } = await admin.auth.admin.getUserById(instructorId);
  const email = u?.user?.email ?? undefined;

  // Reuse an existing supplier card with the same email or name, else add one.
  let supplierId = 0;
  if (email) {
    const byEmail = await listOrEmpty('supplier', 'get_list', { email, list_type: 'array', detail_level: 1 }, 'suppliers');
    supplierId = Number(byEmail[0]?.supplier_id ?? 0);
  }
  if (!supplierId && name) {
    const byName = await listOrEmpty('supplier', 'get_list', { supplier_name: name, list_type: 'array', detail_level: 0 }, 'suppliers');
    supplierId = Number(byName.find((s) => String(s.supplier_name).trim() === name)?.supplier_id ?? 0);
  }
  if (!supplierId) {
    const added = await icount('supplier', 'add', {
      supplier_name: name || email || 'Instructor',
      email,
      notes: 'RSYoga instructor',
    });
    supplierId = Number(added.supplier_id);
  }
  await admin.from('profiles').update({ icount_supplier_id: supplierId }).eq('id', instructorId);
  return { supplierId, name };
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
    if (body.action === 'link') {
      const { supplierId } = await ensureSupplier(admin, String(body.instructorId));
      return json({ supplierId });
    }

    if (body.action === 'record') {
      const m = /^(\d{4})-(\d{2})$/.exec(String(body.month));
      if (!m) return json({ error: 'bad_month' }, 400);
      const month = `${m[1]}-${m[2]}-01`;
      const instructorId = String(body.instructorId);
      const amountPaid = Number(body.amountPaid);
      if (!(amountPaid > 0)) return json({ error: 'missing_sum' }, 400);

      const { data: rows, error } = await admin.rpc('_instructor_month', { p_month: month });
      if (error) throw new Error(error.message);
      // deno-lint-ignore no-explicit-any
      const row = (rows ?? []).find((r: any) => r.instructor_id === instructorId);
      if (!row) return json({ error: 'not_an_instructor' }, 404);
      if (row.paid_at) return json({ error: 'already_paid' }, 409);

      const { supplierId, name } = await ensureSupplier(admin, instructorId);
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
      const expenseId = await createExpense({
        supplierId,
        expenseTypeId: body.expenseTypeId,
        doctype: body.doctype,
        docnum: body.docnum,
        total: amountPaid,
        noVat: body.noVat === true,
        date: today,
        paid: true,
        comment: `שכר מדריך/ה ${name} ${m[2]}/${m[1]}: ${row.group_count} משתתפים בקבוצה, ${row.private_count} בפרטי`,
        image: body.image,
        fileId: body.fileId,
      });

      const { error: insErr } = await admin.from('instructor_payouts').insert({
        instructor_id: instructorId,
        instructor_name: name,
        month,
        group_count: row.group_count,
        private_count: row.private_count,
        amount_due: row.amount_due,
        amount_paid: amountPaid,
        instructor_doctype: body.doctype ?? null,
        instructor_docnum: body.docnum ?? null,
        icount_expense_id: expenseId,
        created_by: caller.id,
      });
      if (insErr) {
        // The expense exists in iCount; report it so it isn't recorded twice.
        console.error('payout row failed after expense', expenseId, insErr);
        return json({ error: 'saved_in_icount_only', expenseId }, 500);
      }
      return json({ expenseId });
    }

    return json({ error: 'unknown_action' }, 400);
  } catch (e) {
    console.error('instructor-pay', body.action, e);
    return json({ error: (e as Error).message }, 502);
  }
});
