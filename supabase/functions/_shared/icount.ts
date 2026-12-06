// Minimal iCount API v3 client for Edge Functions.
// Docs: https://apiv3.icount.co.il/  — every call is POST JSON to
// https://api.icount.co.il/api/v3.php/<module>/<method>.
// The token (ICOUNT_TOKEN secret) belongs to a dedicated, limited iCount user.

const BASE = 'https://api.icount.co.il/api/v3.php';

export class ICountError extends Error {
  constructor(public reason: string, message: string, public data?: unknown) {
    super(message);
  }
}

function token(): string {
  const t = Deno.env.get('ICOUNT_TOKEN');
  if (!t) throw new ICountError('not_configured', 'ICOUNT_TOKEN secret is not set');
  return t;
}

// deno-lint-ignore no-explicit-any
export async function icount<T = any>(module: string, method: string, body: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`${BASE}/${module}/${method}`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  // deno-lint-ignore no-explicit-any
  let data: any;
  try { data = JSON.parse(text); } catch {
    throw new ICountError('bad_response', `iCount ${module}/${method}: HTTP ${res.status}`);
  }
  if (!res.ok || data?.status === false) {
    const reason = data?.reason ?? `http_${res.status}`;
    throw new ICountError(reason, `iCount ${module}/${method}: ${data?.error_description ?? reason}`, data);
  }
  return data as T;
}

// Multipart call, for file uploads (expense scans).
// deno-lint-ignore no-explicit-any
export async function icountUpload<T = any>(module: string, method: string, fields: Record<string, string | number | boolean | undefined | null>, file: { field: string; blob: Blob; name: string }): Promise<T> {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined || v === null || v === '') continue;
    form.append(k, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
  }
  form.append(file.field, file.blob, file.name);
  const res = await fetch(`${BASE}/${module}/${method}`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token()}` },
    body: form,
  });
  // deno-lint-ignore no-explicit-any
  const data: any = await res.json().catch(() => null);
  if (!res.ok || !data || data.status === false) {
    const reason = data?.reason ?? `http_${res.status}`;
    throw new ICountError(reason, `iCount ${module}/${method}: ${data?.error_description ?? reason}`, data);
  }
  return data as T;
}
