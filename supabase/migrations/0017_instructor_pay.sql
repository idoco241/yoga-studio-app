-- 0017: instructor pay
--
-- All money goes to the owner's company; each month the owner pays every
-- instructor per billable participant in their lessons.
--
-- Billable participant = a booking in a class that already started which was
--   * still confirmed, or
--   * cancelled after the no-refund cutoff (the lesson was forfeited).
-- On-time cancellations, waitlisters never promoted and classes the studio
-- cancelled (everyone refunded, class deleted) don't count.
-- Lesson kind: private when the class category contains "private", else group.
-- Month = the class date in Israel time.

-- ── Remember late cancellations ──────────────────────────────────────────────
alter table public.bookings
  add column if not exists cancelled_at timestamptz,
  add column if not exists forfeited    boolean not null default false;

-- Earlier cancellations: a charge that was never refunded means forfeited.
update public.bookings b
set forfeited = true
where b.status = 'cancelled'
  and (select count(*) from public.credit_ledger l where l.booking_id = b.id and l.reason = 'booking')
    > (select count(*) from public.credit_ledger l where l.booking_id = b.id and l.reason in ('refund', 'class_cancelled'));

-- cancel_booking (0009) + records when and whether the lesson was forfeited
create or replace function public.cancel_booking(p_booking_id uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_uid     uuid := auth.uid();
  v_class   uuid;
  v_cls     public.classes;
  v_bk      public.bookings;
  v_cutoff  integer;
  v_result  text := 'none';
begin
  select class_id into v_class from bookings
  where id = p_booking_id and client_id = v_uid;
  if not found then raise exception 'booking_not_found'; end if;

  -- Same lock order as book_class: class first, then the booking
  select * into v_cls from classes where id = v_class for update;
  select * into v_bk  from bookings
  where id = p_booking_id and client_id = v_uid and status != 'cancelled' for update;
  if not found then raise exception 'booking_not_found'; end if;
  if v_cls.scheduled_at <= now() then raise exception 'class_started'; end if;

  if v_bk.status = 'confirmed' and v_bk.pass_id is not null then
    select cancel_cutoff_hours into v_cutoff from studio_settings;
    if now() <= v_cls.scheduled_at - make_interval(hours => coalesce(v_cutoff, 12)) then
      perform _refund_pass(v_bk.pass_id, v_uid, v_bk.id, 'refund', v_cls.title);
      v_result := 'refunded';
    else
      v_result := 'forfeited';
    end if;
  end if;

  update bookings
  set status = 'cancelled', pass_id = null, cancelled_at = now(),
      forfeited = forfeited or (v_result = 'forfeited')
  where id = p_booking_id;

  perform _promote_waitlist(v_class);
  return v_result;
end;
$$;

-- ── Rates ────────────────────────────────────────────────────────────────────
-- Amount per billable participant. A change applies from its date, so past
-- months keep the rate they had. instructor_id null = the studio-wide rate;
-- a row with an instructor overrides it for that instructor.
create table if not exists public.instructor_rates (
  id              uuid primary key default gen_random_uuid(),
  instructor_id   uuid references public.profiles(id) on delete cascade,
  lesson_kind     text not null check (lesson_kind in ('group', 'private')),
  amount          numeric(10, 2) not null check (amount >= 0),
  effective_from  date not null,
  created_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  unique nulls not distinct (instructor_id, lesson_kind, effective_from)
);
create index if not exists instructor_rates_instructor_idx on public.instructor_rates (instructor_id);
create index if not exists instructor_rates_created_by_idx on public.instructor_rates (created_by);

alter table public.instructor_rates enable row level security;
create policy "instructor_rates: staff read"
  on public.instructor_rates for select to authenticated
  using ((select public.current_user_role()) in ('owner', 'instructor'));
create policy "instructor_rates: owner insert"
  on public.instructor_rates for insert to authenticated
  with check ((select public.current_user_role()) = 'owner');
create policy "instructor_rates: owner update"
  on public.instructor_rates for update to authenticated
  using ((select public.current_user_role()) = 'owner');
create policy "instructor_rates: owner delete"
  on public.instructor_rates for delete to authenticated
  using ((select public.current_user_role()) = 'owner');

-- ── Payouts ──────────────────────────────────────────────────────────────────
-- One per instructor per month, written by the instructor-pay Edge Function
-- after it records the expense in iCount.
create table if not exists public.instructor_payouts (
  id                  uuid primary key default gen_random_uuid(),
  instructor_id       uuid references public.profiles(id) on delete set null,
  instructor_name     text not null,
  month               date not null check (extract(day from month) = 1),
  group_count         integer not null,
  private_count       integer not null,
  amount_due          numeric(10, 2) not null,
  amount_paid         numeric(10, 2) not null,
  instructor_doctype  text,
  instructor_docnum   text,
  icount_expense_id   integer,
  paid_at             timestamptz not null default now(),
  created_by          uuid references public.profiles(id) on delete set null,
  unique (instructor_id, month)
);
create index if not exists instructor_payouts_created_by_idx on public.instructor_payouts (created_by);

alter table public.instructor_payouts enable row level security;
create policy "instructor_payouts: owner or own"
  on public.instructor_payouts for select to authenticated
  using ((select public.current_user_role()) = 'owner' or instructor_id = (select auth.uid()));

-- ── Counting ─────────────────────────────────────────────────────────────────
-- Rate for one instructor, lesson kind and day (instructor override first).
create or replace function public._instructor_rate(p_instructor uuid, p_kind text, p_day date)
returns numeric
language sql stable set search_path = public as $$
  select amount from instructor_rates
  where lesson_kind = p_kind and effective_from <= p_day
    and (instructor_id = p_instructor or instructor_id is null)
  order by (instructor_id is not null) desc, effective_from desc
  limit 1;
$$;

-- Every class of one month that already started, with its billable count.
create or replace function public._instructor_month_classes(p_month date)
returns table (
  class_id uuid, instructor_id uuid, title text, scheduled_at timestamptz,
  lesson_kind text, participants integer, rate numeric, amount numeric
)
language sql stable set search_path = public as $$
  with c as (
    select cl.*,
           case when cl.category ~* 'private' then 'private' else 'group' end as kind,
           (cl.scheduled_at at time zone 'Asia/Jerusalem')::date as day
    from classes cl
    where (cl.scheduled_at at time zone 'Asia/Jerusalem') >= date_trunc('month', p_month)
      and (cl.scheduled_at at time zone 'Asia/Jerusalem') <  date_trunc('month', p_month) + interval '1 month'
      and cl.scheduled_at <= now()
  )
  select c.id, c.instructor_id, c.title, c.scheduled_at, c.kind,
         n.cnt,
         coalesce(_instructor_rate(c.instructor_id, c.kind, c.day), 0),
         n.cnt * coalesce(_instructor_rate(c.instructor_id, c.kind, c.day), 0)
  from c
  cross join lateral (
    select count(*)::integer as cnt from bookings b
    where b.class_id = c.id
      and (b.status = 'confirmed' or (b.status = 'cancelled' and b.forfeited))
  ) n
  order by c.scheduled_at;
$$;

-- Totals per instructor for one month (staff + anyone who taught that month).
create or replace function public._instructor_month(p_month date)
returns table (
  instructor_id uuid, instructor_name text, role text,
  group_count integer, private_count integer, amount_due numeric,
  paid_amount numeric, paid_at timestamptz, icount_supplier_id integer
)
language sql stable set search_path = public as $$
  with mc as (select * from _instructor_month_classes(p_month)),
  people as (
    select id from profiles where role in ('owner', 'instructor')
    union
    select distinct instructor_id from mc
  )
  select p.id, p.display_name, p.role::text,
         coalesce(sum(mc.participants) filter (where mc.lesson_kind = 'group'), 0)::integer,
         coalesce(sum(mc.participants) filter (where mc.lesson_kind = 'private'), 0)::integer,
         coalesce(sum(mc.amount), 0),
         po.amount_paid, po.paid_at, p.icount_supplier_id
  from people x
  join profiles p on p.id = x.id
  left join mc on mc.instructor_id = p.id
  left join instructor_payouts po on po.instructor_id = p.id and po.month = date_trunc('month', p_month)::date
  group by p.id, p.display_name, p.role, po.amount_paid, po.paid_at, p.icount_supplier_id
  order by (p.role = 'owner'), p.display_name;
$$;

-- App-facing: the owner sees everyone, an instructor only themselves.
create or replace function public.get_instructor_month(p_month date)
returns table (
  instructor_id uuid, instructor_name text, role text,
  group_count integer, private_count integer, amount_due numeric,
  paid_amount numeric, paid_at timestamptz
)
language plpgsql stable security definer set search_path = public as $$
declare v_role text := current_user_role()::text;
begin
  if coalesce(v_role, '') not in ('owner', 'instructor') then raise exception 'not_authorized'; end if;
  return query
    select m.instructor_id, m.instructor_name, m.role, m.group_count, m.private_count,
           m.amount_due, m.paid_amount, m.paid_at
    from _instructor_month(p_month) m
    where v_role = 'owner' or m.instructor_id = auth.uid();
end;
$$;

create or replace function public.get_instructor_month_classes(p_month date, p_instructor uuid)
returns table (
  class_id uuid, title text, scheduled_at timestamptz,
  lesson_kind text, participants integer, rate numeric, amount numeric
)
language plpgsql stable security definer set search_path = public as $$
declare v_role text := current_user_role()::text;
begin
  if v_role is distinct from 'owner' and not (v_role = 'instructor' and p_instructor = auth.uid()) then
    raise exception 'not_authorized';
  end if;
  return query
    select c.class_id, c.title, c.scheduled_at, c.lesson_kind, c.participants, c.rate, c.amount
    from _instructor_month_classes(p_month) c
    where c.instructor_id = p_instructor;
end;
$$;

revoke execute on function public._instructor_rate(uuid, text, date)       from public, anon, authenticated;
revoke execute on function public._instructor_month_classes(date)          from public, anon, authenticated;
revoke execute on function public._instructor_month(date)                  from public, anon, authenticated;
grant  execute on function public._instructor_rate(uuid, text, date)       to service_role;
grant  execute on function public._instructor_month_classes(date)          to service_role;
grant  execute on function public._instructor_month(date)                  to service_role;
revoke execute on function public.get_instructor_month(date)               from public, anon;
revoke execute on function public.get_instructor_month_classes(date, uuid) from public, anon;
grant  execute on function public.get_instructor_month(date)               to authenticated;
grant  execute on function public.get_instructor_month_classes(date, uuid) to authenticated;
