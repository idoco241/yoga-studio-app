-- Replace the post-lesson payment flow with prepaid passes + credit balance.

-- ── 1. Remove the old flow ───────────────────────────────────────────────────
DROP FUNCTION IF EXISTS public.get_payment_review(uuid);
DROP FUNCTION IF EXISTS public.set_payment_method(uuid, public.payment_method);
DROP TABLE    IF EXISTS public.payments;
DROP TYPE     IF EXISTS public.payment_method;
ALTER TABLE public.classes DROP COLUMN IF EXISTS payment_notified_at;

-- ── 2. New tables ────────────────────────────────────────────────────────────
CREATE TYPE public.pass_kind AS ENUM ('single', 'punch', 'unlimited');

-- Catalog of passes that can be bought / granted
CREATE TABLE public.pass_products (
  id            uuid primary key default gen_random_uuid(),
  name_he       text not null,
  name_en       text not null,
  kind          public.pass_kind not null,
  credits       int,                       -- null for unlimited
  validity_days int not null check (validity_days > 0),
  price         numeric(10, 2) not null check (price >= 0),
  active        boolean not null default true,
  sort_order    int not null default 0,
  created_at    timestamptz not null default now(),
  check ((kind = 'unlimited') = (credits is null)),
  check (credits is null or credits > 0)
);

-- Online purchase attempts. Provider-neutral; unused until the payment step is built.
CREATE TABLE public.pass_orders (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid not null references public.profiles(id) on delete cascade,
  product_id   uuid not null references public.pass_products(id),
  amount       numeric(10, 2) not null,
  status       text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  provider     text,
  provider_ref text,
  created_at   timestamptz not null default now(),
  paid_at      timestamptz
);

-- A pass held by a client
CREATE TABLE public.client_passes (
  id                uuid primary key default gen_random_uuid(),
  client_id         uuid not null references public.profiles(id) on delete cascade,
  product_id        uuid not null references public.pass_products(id),
  kind              public.pass_kind not null,
  credits_total     int,
  credits_remaining int check (credits_remaining >= 0),   -- null = unlimited
  expires_at        timestamptz not null,
  source            text not null check (source in ('purchase', 'staff_grant')),
  granted_by        uuid references public.profiles(id),
  order_id          uuid unique references public.pass_orders(id),
  created_at        timestamptz not null default now()
);

ALTER TABLE public.bookings
  ADD COLUMN pass_id uuid references public.client_passes(id) on delete set null;

-- Audit trail of every credit movement
CREATE TABLE public.credit_ledger (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references public.profiles(id) on delete cascade,
  pass_id    uuid references public.client_passes(id) on delete set null,
  booking_id uuid references public.bookings(id) on delete set null,
  delta      int not null,
  reason     text not null check (reason in ('grant', 'purchase', 'booking', 'refund', 'class_cancelled')),
  note       text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- Single-row studio configuration
CREATE TABLE public.studio_settings (
  id                  boolean primary key default true check (id),
  cancel_cutoff_hours int not null default 12 check (cancel_cutoff_hours >= 0)
);

CREATE INDEX client_passes_client_idx ON public.client_passes (client_id, expires_at);
CREATE INDEX client_passes_product_idx ON public.client_passes (product_id);
CREATE INDEX client_passes_granted_by_idx ON public.client_passes (granted_by);
CREATE INDEX pass_orders_client_idx   ON public.pass_orders (client_id);
CREATE INDEX pass_orders_product_idx  ON public.pass_orders (product_id);
CREATE INDEX credit_ledger_client_idx ON public.credit_ledger (client_id, created_at desc);
CREATE INDEX credit_ledger_pass_idx   ON public.credit_ledger (pass_id);
CREATE INDEX credit_ledger_booking_idx ON public.credit_ledger (booking_id);
CREATE INDEX credit_ledger_created_by_idx ON public.credit_ledger (created_by);
CREATE INDEX bookings_pass_idx        ON public.bookings (pass_id);

-- ── 3. RLS ───────────────────────────────────────────────────────────────────
ALTER TABLE public.pass_products   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pass_orders     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_passes   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_ledger   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.studio_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pass_products: authenticated read"
  ON public.pass_products FOR SELECT TO authenticated USING (true);
CREATE POLICY "pass_products: owner insert"
  ON public.pass_products FOR INSERT TO authenticated
  WITH CHECK ((select public.current_user_role()) = 'owner');
CREATE POLICY "pass_products: owner update"
  ON public.pass_products FOR UPDATE TO authenticated
  USING ((select public.current_user_role()) = 'owner');

-- Passes, orders and ledger are written only by SECURITY DEFINER functions.
CREATE POLICY "client_passes: read own or staff"
  ON public.client_passes FOR SELECT TO authenticated
  USING (client_id = (select auth.uid())
         OR (select public.current_user_role()) IN ('owner', 'instructor'));

CREATE POLICY "pass_orders: read own or owner"
  ON public.pass_orders FOR SELECT TO authenticated
  USING (client_id = (select auth.uid())
         OR (select public.current_user_role()) = 'owner');

CREATE POLICY "credit_ledger: read own or staff"
  ON public.credit_ledger FOR SELECT TO authenticated
  USING (client_id = (select auth.uid())
         OR (select public.current_user_role()) IN ('owner', 'instructor'));

CREATE POLICY "studio_settings: authenticated read"
  ON public.studio_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "studio_settings: owner update"
  ON public.studio_settings FOR UPDATE TO authenticated
  USING ((select public.current_user_role()) = 'owner');

-- Clients could previously insert/update bookings directly, which would bypass
-- the credit check in book_class. Booking and cancelling now go through RPCs only.
DROP POLICY "bookings: client insert" ON public.bookings;
DROP POLICY "bookings: update"        ON public.bookings;
CREATE POLICY "bookings: staff update"
  ON public.bookings FOR UPDATE
  USING (public.current_user_role() IN ('owner', 'instructor'));

-- ── 4. Internal helpers (not callable through the API) ───────────────────────

-- Creates a pass from a product and records it in the ledger.
CREATE FUNCTION public._grant_pass(
  p_client_id  uuid,
  p_product_id uuid,
  p_source     text,
  p_granted_by uuid,
  p_order_id   uuid
) RETURNS uuid
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_prod public.pass_products;
  v_id   uuid;
BEGIN
  SELECT * INTO v_prod FROM pass_products WHERE id = p_product_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'product_not_found'; END IF;

  INSERT INTO client_passes
    (client_id, product_id, kind, credits_total, credits_remaining, expires_at, source, granted_by, order_id)
  VALUES
    (p_client_id, v_prod.id, v_prod.kind, v_prod.credits, v_prod.credits,
     now() + make_interval(days => v_prod.validity_days), p_source, p_granted_by, p_order_id)
  RETURNING id INTO v_id;

  INSERT INTO credit_ledger (client_id, pass_id, delta, reason, note, created_by)
  VALUES (p_client_id, v_id, coalesce(v_prod.credits, 0),
          CASE WHEN p_source = 'purchase' THEN 'purchase' ELSE 'grant' END,
          v_prod.name_he, p_granted_by);

  RETURN v_id;
END;
$$;

-- Picks (and locks) the pass a client would spend on a class starting at p_at.
-- Unlimited first, then the card that expires soonest. Null when nothing is usable.
CREATE FUNCTION public._usable_pass(p_client_id uuid, p_at timestamptz)
RETURNS uuid
LANGUAGE sql SET search_path = public AS $$
  SELECT id FROM client_passes
  WHERE client_id = p_client_id
    AND expires_at >= p_at
    AND (credits_remaining IS NULL OR credits_remaining > 0)
  ORDER BY (credits_remaining IS NULL) DESC, expires_at
  LIMIT 1
  FOR UPDATE;
$$;

-- Spends one credit (no-op on the counter for unlimited passes) and logs it.
CREATE FUNCTION public._charge_pass(p_pass_id uuid, p_client_id uuid, p_booking_id uuid, p_note text)
RETURNS void
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_counted boolean;
BEGIN
  UPDATE client_passes SET credits_remaining = credits_remaining - 1
  WHERE id = p_pass_id AND credits_remaining IS NOT NULL;
  v_counted := FOUND;

  INSERT INTO credit_ledger (client_id, pass_id, booking_id, delta, reason, note, created_by)
  VALUES (p_client_id, p_pass_id, p_booking_id, CASE WHEN v_counted THEN -1 ELSE 0 END,
          'booking', p_note, auth.uid());
END;
$$;

-- Returns one credit to the pass that paid for a booking and logs it.
CREATE FUNCTION public._refund_pass(p_pass_id uuid, p_client_id uuid, p_booking_id uuid, p_reason text, p_note text)
RETURNS void
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_counted boolean;
BEGIN
  UPDATE client_passes SET credits_remaining = credits_remaining + 1
  WHERE id = p_pass_id AND credits_remaining IS NOT NULL;
  v_counted := FOUND;

  INSERT INTO credit_ledger (client_id, pass_id, booking_id, delta, reason, note, created_by)
  VALUES (p_client_id, p_pass_id, p_booking_id, CASE WHEN v_counted THEN 1 ELSE 0 END,
          p_reason, p_note, auth.uid());
END;
$$;

-- Fills free spots from the waitlist in order. A waitlister with no usable pass is skipped.
-- Caller must hold the lock on the class row.
CREATE FUNCTION public._promote_waitlist(p_class_id uuid)
RETURNS void
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_cls   public.classes;
  v_free  integer;
  v_pass  uuid;
  r       record;
BEGIN
  SELECT * INTO v_cls FROM classes WHERE id = p_class_id;
  IF NOT FOUND OR v_cls.scheduled_at <= now() THEN RETURN; END IF;

  SELECT v_cls.max_capacity - COUNT(*) INTO v_free
  FROM bookings WHERE class_id = p_class_id AND status = 'confirmed';

  FOR r IN
    SELECT id, client_id FROM bookings
    WHERE class_id = p_class_id AND status = 'waitlist'
    ORDER BY created_at
  LOOP
    EXIT WHEN v_free <= 0;
    v_pass := _usable_pass(r.client_id, v_cls.scheduled_at);
    CONTINUE WHEN v_pass IS NULL;

    UPDATE bookings SET status = 'confirmed', pass_id = v_pass WHERE id = r.id;
    PERFORM _charge_pass(v_pass, r.client_id, r.id, v_cls.title);
    v_free := v_free - 1;
  END LOOP;
END;
$$;

-- ── 5. Booking functions (replace 0005 versions) ─────────────────────────────

-- Atomic book: needs a usable pass. Confirms and spends a credit if there is room,
-- otherwise joins the waitlist without charge.
CREATE OR REPLACE FUNCTION public.book_class(p_class_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid       uuid := auth.uid();
  v_cls       public.classes;
  v_confirmed integer;
  v_pass      uuid;
  v_booking   uuid;
  v_status    public.booking_status;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  -- Lock the class so concurrent bookings can't both take the last spot
  SELECT * INTO v_cls FROM classes WHERE id = p_class_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'class_not_found'; END IF;
  IF v_cls.scheduled_at <= now() THEN RAISE EXCEPTION 'class_started'; END IF;

  IF EXISTS (SELECT 1 FROM bookings
             WHERE class_id = p_class_id AND client_id = v_uid AND status != 'cancelled') THEN
    RAISE EXCEPTION 'already_booked';
  END IF;

  v_pass := _usable_pass(v_uid, v_cls.scheduled_at);
  IF v_pass IS NULL THEN RAISE EXCEPTION 'no_credits'; END IF;

  SELECT COUNT(*) INTO v_confirmed
  FROM bookings WHERE class_id = p_class_id AND status = 'confirmed';

  v_status := CASE WHEN v_confirmed < v_cls.max_capacity THEN 'confirmed' ELSE 'waitlist' END;

  INSERT INTO bookings (class_id, client_id, status, pass_id)
  VALUES (p_class_id, v_uid, v_status, CASE WHEN v_status = 'confirmed' THEN v_pass END)
  ON CONFLICT (class_id, client_id) DO UPDATE
    SET status = EXCLUDED.status, pass_id = EXCLUDED.pass_id,
        attended = false, created_at = now()
  RETURNING id INTO v_booking;

  IF v_status = 'confirmed' THEN
    PERFORM _charge_pass(v_pass, v_uid, v_booking, v_cls.title);
  END IF;

  RETURN v_status::text;
END;
$$;

-- Cancel own booking. Refunds the credit when cancelled before the cutoff, then
-- promotes from the waitlist. Returns 'refunded' | 'forfeited' | 'none'.
DROP FUNCTION public.cancel_booking(uuid);
CREATE FUNCTION public.cancel_booking(p_booking_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_class   uuid;
  v_cls     public.classes;
  v_bk      public.bookings;
  v_cutoff  integer;
  v_result  text := 'none';
BEGIN
  SELECT class_id INTO v_class FROM bookings
  WHERE id = p_booking_id AND client_id = v_uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'booking_not_found'; END IF;

  -- Same lock order as book_class: class first, then the booking
  SELECT * INTO v_cls FROM classes WHERE id = v_class FOR UPDATE;
  SELECT * INTO v_bk  FROM bookings
  WHERE id = p_booking_id AND client_id = v_uid AND status != 'cancelled' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'booking_not_found'; END IF;
  IF v_cls.scheduled_at <= now() THEN RAISE EXCEPTION 'class_started'; END IF;

  IF v_bk.status = 'confirmed' AND v_bk.pass_id IS NOT NULL THEN
    SELECT cancel_cutoff_hours INTO v_cutoff FROM studio_settings;
    IF now() <= v_cls.scheduled_at - make_interval(hours => coalesce(v_cutoff, 12)) THEN
      PERFORM _refund_pass(v_bk.pass_id, v_uid, v_bk.id, 'refund', v_cls.title);
      v_result := 'refunded';
    ELSE
      v_result := 'forfeited';
    END IF;
  END IF;

  UPDATE bookings SET status = 'cancelled', pass_id = NULL WHERE id = p_booking_id;

  PERFORM _promote_waitlist(v_class);
  RETURN v_result;
END;
$$;

-- Staff cancels a whole class: every confirmed attendee gets their credit back.
CREATE FUNCTION public.cancel_class(p_class_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_cls public.classes;
  r     record;
BEGIN
  IF current_user_role() NOT IN ('owner', 'instructor') THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  SELECT * INTO v_cls FROM classes WHERE id = p_class_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'class_not_found'; END IF;

  -- A class that already took place keeps its spent credits
  IF v_cls.scheduled_at > now() THEN
    FOR r IN
      SELECT id, client_id, pass_id FROM bookings
      WHERE class_id = p_class_id AND status = 'confirmed' AND pass_id IS NOT NULL
    LOOP
      PERFORM _refund_pass(r.pass_id, r.client_id, r.id, 'class_cancelled', v_cls.title);
    END LOOP;
  END IF;

  DELETE FROM classes WHERE id = p_class_id;
END;
$$;

-- ── 6. Passes: grant, fulfil, balance ────────────────────────────────────────

-- Owner hands a pass to a client (paid outside the app).
CREATE FUNCTION public.owner_grant_pass(p_client_id uuid, p_product_id uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF current_user_role() IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_client_id) THEN
    RAISE EXCEPTION 'client_not_found';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pass_products WHERE id = p_product_id AND active) THEN
    RAISE EXCEPTION 'product_not_found';
  END IF;
  RETURN _grant_pass(p_client_id, p_product_id, 'staff_grant', auth.uid(), NULL);
END;
$$;

-- Called by the payment IPN Edge Function (service role) once an order is paid.
-- Idempotent: a repeated notification grants nothing.
CREATE FUNCTION public.fulfill_pass_order(p_order_id uuid, p_provider_ref text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_order public.pass_orders;
  v_pass  uuid;
BEGIN
  SELECT * INTO v_order FROM pass_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'order_not_found'; END IF;

  IF v_order.status = 'paid' THEN
    SELECT id INTO v_pass FROM client_passes WHERE order_id = p_order_id;
    RETURN v_pass;
  END IF;

  UPDATE pass_orders
  SET status = 'paid', paid_at = now(), provider_ref = coalesce(p_provider_ref, provider_ref)
  WHERE id = p_order_id;

  RETURN _grant_pass(v_order.client_id, v_order.product_id, 'purchase', NULL, p_order_id);
END;
$$;

-- Current user's balance summary (always one row).
CREATE FUNCTION public.get_my_balance()
RETURNS TABLE (
  credits             integer,
  unlimited_until     timestamptz,
  next_expiry         timestamptz,
  cancel_cutoff_hours integer
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    coalesce(SUM(cp.credits_remaining), 0)::integer,
    MAX(cp.expires_at) FILTER (WHERE cp.credits_remaining IS NULL),
    MIN(cp.expires_at) FILTER (WHERE cp.credits_remaining > 0),
    (SELECT s.cancel_cutoff_hours FROM studio_settings s)
  FROM client_passes cp
  WHERE cp.client_id = auth.uid()
    AND cp.expires_at > now()
    AND (cp.credits_remaining IS NULL OR cp.credits_remaining > 0);
$$;

-- Staff: every client with their balance.
CREATE FUNCTION public.get_clients_overview()
RETURNS TABLE (
  client_id       uuid,
  display_name    text,
  credits         integer,
  unlimited_until timestamptz,
  next_expiry     timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    p.id,
    p.display_name,
    coalesce(SUM(cp.credits_remaining), 0)::integer,
    MAX(cp.expires_at) FILTER (WHERE cp.credits_remaining IS NULL),
    MIN(cp.expires_at) FILTER (WHERE cp.credits_remaining > 0)
  FROM profiles p
  LEFT JOIN client_passes cp
    ON cp.client_id = p.id
   AND cp.expires_at > now()
   AND (cp.credits_remaining IS NULL OR cp.credits_remaining > 0)
  WHERE p.role = 'client'
    AND current_user_role() IN ('owner', 'instructor')
  GROUP BY p.id, p.display_name
  ORDER BY p.display_name;
$$;

-- ── 7. Privileges ────────────────────────────────────────────────────────────
-- Supabase grants EXECUTE on new public functions to anon/authenticated by default.
REVOKE EXECUTE ON FUNCTION public._grant_pass(uuid, uuid, text, uuid, uuid)       FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public._usable_pass(uuid, timestamptz)                 FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public._charge_pass(uuid, uuid, uuid, text)            FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public._refund_pass(uuid, uuid, uuid, text, text)      FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public._promote_waitlist(uuid)                         FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.fulfill_pass_order(uuid, text)                  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.book_class(uuid)                                FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.cancel_booking(uuid)                            FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.cancel_class(uuid)                              FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.owner_grant_pass(uuid, uuid)                    FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_my_balance()                                FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_clients_overview()                          FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.fulfill_pass_order(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.book_class(uuid)               TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_booking(uuid)           TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_class(uuid)             TO authenticated;
GRANT EXECUTE ON FUNCTION public.owner_grant_pass(uuid, uuid)   TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_balance()               TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_clients_overview()         TO authenticated;

-- ── 8. Seed ──────────────────────────────────────────────────────────────────
INSERT INTO public.studio_settings (id) VALUES (true);

-- Placeholder prices — the owner sets the real ones.
INSERT INTO public.pass_products (name_he, name_en, kind, credits, validity_days, price, sort_order) VALUES
  ('שיעור בודד',          'Single class',      'single',    1,    30,  60, 1),
  ('כרטיסייה 10 שיעורים', '10-class card',     'punch',     10,   90, 500, 2),
  ('מנוי חודשי חופשי',    'Monthly unlimited', 'unlimited', NULL, 30, 450, 3);
