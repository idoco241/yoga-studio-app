-- 0016: iCount integration foundation
--
-- * Links app users to iCount: clients → iCount client cards, instructors →
--   iCount suppliers. Only Edge Functions (service role) write these ids.
-- * pass_orders gets what the iCount payment flow needs.
-- * Orders outlive a deleted client (the tax document in iCount stays, so the
--   order row is kept, anonymised).
-- * report_runs logs the monthly accountant email.

-- ── Links to iCount ───────────────────────────────────────────────────────────
alter table public.profiles
  add column if not exists icount_client_id   integer,
  add column if not exists icount_supplier_id integer;

-- ── Orders ───────────────────────────────────────────────────────────────────
alter table public.pass_orders
  add column if not exists ipn_secret       uuid not null default gen_random_uuid(),
  add column if not exists sale_url         text,
  add column if not exists icount_doctype   text,
  add column if not exists icount_docnum    integer,
  add column if not exists icount_doc_url   text,
  add column if not exists failure_reason   text;

-- Keep orders when a client deletes their account (accounting records)
alter table public.pass_orders alter column client_id drop not null;
alter table public.pass_orders
  drop constraint pass_orders_client_id_fkey,
  add constraint pass_orders_client_id_fkey
    foreign key (client_id) references public.profiles(id) on delete set null;

-- The order's pass must not block that: client_passes.order_id stays as is
-- (client_passes cascade-deletes with the client).

-- Clients may read their own orders (the app polls one after paying) but never
-- the IPN secret. Column-level grant: everything except ipn_secret.
revoke select on public.pass_orders from anon, authenticated;
grant select (id, client_id, product_id, amount, status, provider, provider_ref,
              created_at, paid_at, sale_url, icount_doctype, icount_docnum,
              icount_doc_url, failure_reason)
  on public.pass_orders to authenticated;

-- Grants the pass for a paid order. Idempotent. If the client deleted their
-- account in the meantime, the order is marked paid and nothing is granted.
create or replace function public.fulfill_pass_order(p_order_id uuid, p_provider_ref text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_order public.pass_orders;
  v_pass  uuid;
begin
  select * into v_order from pass_orders where id = p_order_id for update;
  if not found then raise exception 'order_not_found'; end if;

  if v_order.status = 'paid' then
    select id into v_pass from client_passes where order_id = p_order_id;
    return v_pass;
  end if;

  update pass_orders
  set status = 'paid', paid_at = now(), failure_reason = null,
      provider_ref = coalesce(p_provider_ref, provider_ref)
  where id = p_order_id;

  if v_order.client_id is null then return null; end if;
  return _grant_pass(v_order.client_id, v_order.product_id, 'purchase', null, p_order_id);
end;
$$;

revoke execute on function public.fulfill_pass_order(uuid, text) from public, anon, authenticated;
grant execute on function public.fulfill_pass_order(uuid, text) to service_role;

-- ── Monthly accountant report log ────────────────────────────────────────────
create table if not exists public.report_runs (
  period     date primary key,               -- first day of the reported month
  status     text not null check (status in ('sent', 'failed')),
  sent_to    text,
  error      text,
  income_count  integer,
  expense_count integer,
  created_at timestamptz not null default now()
);

alter table public.report_runs enable row level security;

create policy "report_runs: owner read"
  on public.report_runs for select to authenticated
  using ((select public.current_user_role()) = 'owner');
