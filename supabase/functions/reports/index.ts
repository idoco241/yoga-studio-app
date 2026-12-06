// Monthly income and expense reports, read live from iCount. Owner only.
// POST { action, month: 'YYYY-MM' } with the user's JWT.
//
//   month                      → { income, expenses } rows for the screen
//   file    { kind }           → { filename, base64 } — an .xlsx of one report
//   preview { kind }           → { html } — the same report as a table, for viewing in the app
//                                (kind: 'income' | 'expenses'), Hebrew, RTL
//
// Income = every income document iCount issued that month (receipts for an
// exempt dealer), including cancellations, so totals net out correctly.
import * as XLSX from 'npm:xlsx@0.18.5';
import { adminClient, corsHeaders, getCaller, json } from '../_shared/auth.ts';
import { listOrEmpty, monthRange } from '../_shared/expenses.ts';

// Document types that are income (others, like quotes and orders, are not)
const INCOME_DOCTYPES = ['receipt', 'invrec', 'invoice', 'refund', 'credit'];
const DOCTYPE_HE: Record<string, string> = {
  receipt: 'קבלה', invrec: 'חשבונית מס קבלה', invoice: 'חשבונית מס', refund: 'קבלה על החזר', credit: 'חשבונית זיכוי',
};

type IncomeRow = {
  date: string; doctype: string; doctypeName: string; docnum: string; client: string;
  description: string; total: number; method: string; status: 'ok' | 'cancelled' | 'cancellation';
  url: string | null;
};
type ExpenseRow = {
  date: string; supplier: string; type: string; doctype: string; docnum: string;
  total: number; paid: boolean; draft: boolean;
};

// deno-lint-ignore no-explicit-any
function payMethod(d: any): string {
  const m: string[] = [];
  if (d.has_cc === '1') m.push('אשראי');
  if (d.has_bt === '1') m.push('העברה בנקאית');
  if (d.has_cash === '1') m.push('מזומן');
  if (d.has_cheques === '1') m.push('צ׳ק');
  if (d.has_pp === '1') m.push('PayPal');
  if (d.has_barter === '1') m.push('ברטר');
  return m.join(', ');
}

async function income(month: string): Promise<IncomeRow[]> {
  const { start, end } = monthRange(month);
  const docs = await listOrEmpty('doc', 'search', {
    start_date: start, end_date: end,
    detail_level: 10, get_doc_url: true, sort_field: 'dateissued', sort_order: 'ASC', max_results: 1000,
  }, 'results_list');
  // deno-lint-ignore no-explicit-any
  return docs.filter((d: any) => INCOME_DOCTYPES.includes(d.doctype)).map((d: any) => ({
    date: d.dateissued,
    doctype: d.doctype,
    doctypeName: DOCTYPE_HE[d.doctype] ?? d.doctype,
    docnum: String(d.docnum),
    client: d.client_name ?? '',
    // deno-lint-ignore no-explicit-any
    description: (d.items ?? []).map((i: any) => i.description).filter(Boolean).join(', '),
    total: Number(d.total ?? 0),
    method: payMethod(d),
    status: d.is_cancellation ? 'cancellation' : d.is_cancelled ? 'cancelled' : 'ok',
    url: d.doc_url ?? null,
  }));
}

async function expenses(month: string): Promise<ExpenseRow[]> {
  const { start, end } = monthRange(month);
  const rows = await listOrEmpty('expense', 'search', {
    start_date: start, end_date: end, get_supplier_name: true, get_total_paid: true,
    sort_field: 'invoice_date', sort_order: 'ASC', limit: 1000,
  }, 'results_list');
  // deno-lint-ignore no-explicit-any
  return rows.map((r: any) => ({
    date: r.invoice_date ?? r.expense_date,
    supplier: r.supplier_name ?? '',
    type: r.expense_type_name ?? '',
    doctype: r.expense_doctype ?? '',
    docnum: r.expense_docnum ?? '',
    total: Number(r.expense_sum ?? 0),
    paid: r.expense_paid === '1' || r.expense_paid === 1 || r.expense_paid === true,
    draft: r.is_draft === true || r.is_draft === 1 || r.is_draft === '1',
  }));
}

const EXPENSE_DOCTYPE_HE: Record<string, string> = {
  invoice: 'חשבונית מס', invrec: 'חשבונית מס קבלה', receipt: 'קבלה', credit: 'חשבונית זיכוי',
};

type Sheet = { title: string; header: string[]; rows: (string | number)[][]; total: number; totalCol: number };

function totalRow(s: Sheet): (string | number)[] {
  const r: (string | number)[] = s.header.map(() => '');
  r[0] = 'סה״כ';
  r[s.totalCol] = Math.round(s.total * 100) / 100;
  return r;
}

/** The report as an .xlsx file (base64), Hebrew, right-to-left. */
function xlsx(s: Sheet): string {
  const ws = XLSX.utils.aoa_to_sheet([[s.title], [], s.header, ...s.rows, [], totalRow(s)]);
  ws['!cols'] = s.header.map((h, i) => ({ wch: Math.max(h.length + 2, ...s.rows.map((r) => String(r[i] ?? '').length + 2), 10) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'דוח');
  wb.Workbook = { Views: [{ RTL: true }] };
  return XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
}

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** The same report as a spreadsheet-looking HTML page, for the in-app preview. */
function html(s: Sheet): string {
  const cell = (v: string | number, i: number) =>
    `<td class="${i === s.totalCol ? 'num' : ''}">${esc(typeof v === 'number' ? v.toLocaleString('he-IL', { maximumFractionDigits: 2 }) : v)}</td>`;
  const body = s.rows.map((r, n) => `<tr><th class="rn">${n + 1}</th>${r.map(cell).join('')}</tr>`).join('');
  const tot = totalRow(s);
  return `<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=4">
<style>
body{margin:0;font-family:-apple-system,Roboto,Arial,sans-serif;font-size:13px;color:#222;background:#fff}
h1{font-size:16px;margin:12px}
.wrap{overflow:auto}
table{border-collapse:collapse;white-space:nowrap}
td,th{border:1px solid #d0d0d0;padding:6px 10px;text-align:right}
thead th{background:#eef3ee;font-weight:600;position:sticky;top:0}
th.rn{background:#f5f5f5;color:#888;font-weight:400;text-align:center}
td.num{direction:ltr;text-align:left}
tr.total td{font-weight:700;background:#fafafa}
.empty{padding:12px;color:#888}
</style></head><body>
<h1>${esc(s.title)}</h1>
${s.rows.length === 0 ? '<div class="empty">אין נתונים לחודש זה</div>' : `<div class="wrap"><table>
<thead><tr><th class="rn"></th>${s.header.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
<tbody>${body}<tr class="total"><th class="rn"></th>${tot.map(cell).join('')}</tr></tbody></table></div>`}
</body></html>`;
}

async function sheet(kind: 'income' | 'expenses', month: string): Promise<Sheet> {
  const [y, m] = month.split('-');
  if (kind === 'income') {
    const rows = await income(month);
    const statusHe = { ok: '', cancelled: 'בוטל', cancellation: 'מסמך ביטול' } as const;
    return {
      title: `דוח הכנסות ${m}/${y}`,
      header: ['תאריך', 'סוג מסמך', 'מספר', 'לקוח', 'פירוט', 'סכום (₪)', 'אמצעי תשלום', 'סטטוס'],
      rows: rows.map((r) => [r.date, r.doctypeName, r.docnum, r.client, r.description, r.total, r.method, statusHe[r.status]]),
      total: rows.reduce((s, r) => s + r.total, 0), totalCol: 5,
    };
  }
  const rows = await expenses(month);
  return {
    title: `דוח הוצאות ${m}/${y}`,
    header: ['תאריך', 'ספק', 'סוג הוצאה', 'סוג מסמך', 'מספר מסמך', 'סכום (₪)', 'שולם', 'טיוטה'],
    rows: rows.map((r) => [r.date, r.supplier, r.type, EXPENSE_DOCTYPE_HE[r.doctype] ?? r.doctype, r.docnum, r.total, r.paid ? 'כן' : 'לא', r.draft ? 'כן' : '']),
    total: rows.reduce((s, r) => s + r.total, 0), totalCol: 5,
  };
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
  const month = String(body.month ?? '');
  if (!/^\d{4}-\d{2}$/.test(month)) return json({ error: 'bad_month' }, 400);

  try {
    if (body.action === 'month') {
      const [inc, exp] = await Promise.all([income(month), expenses(month)]);
      return json({ income: inc, expenses: exp });
    }

    if ((body.action === 'file' || body.action === 'preview') && (body.kind === 'income' || body.kind === 'expenses')) {
      const sh = await sheet(body.kind, month);
      if (body.action === 'preview') return json({ html: html(sh) });
      return json({ filename: `${body.kind}-${month}.xlsx`, base64: xlsx(sh) });
    }

    return json({ error: 'unknown_action' }, 400);
  } catch (e) {
    console.error('reports', body.action, e);
    return json({ error: (e as Error).message }, 502);
  }
});
