-- Account deletion (App Store 5.1.1(v) / Google Play requirement).
-- Deleting the auth user cascades through profiles to bookings, client_passes,
-- credit_ledger and pass_orders.

-- "Who did it" columns must not block deleting the person they point to.
-- (A client's cancellation can promote someone else from the waitlist, stamping
-- that other client's ledger row with the canceller as created_by.)
ALTER TABLE public.credit_ledger
  DROP CONSTRAINT credit_ledger_created_by_fkey,
  ADD CONSTRAINT credit_ledger_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.client_passes
  DROP CONSTRAINT client_passes_granted_by_fkey,
  ADD CONSTRAINT client_passes_granted_by_fkey
    FOREIGN KEY (granted_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Deletes a client and everything about them. Frees their upcoming spots first
-- so the waitlist moves up. Not callable from the API; the owner can run
-- `select public._delete_client('<uuid>')` in the SQL editor for a deletion
-- request that arrives by email.
CREATE FUNCTION public._delete_client(p_client_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r record;
BEGIN
  IF (SELECT role FROM profiles WHERE id = p_client_id) IS DISTINCT FROM 'client' THEN
    RAISE EXCEPTION 'not_a_client';
  END IF;

  FOR r IN
    SELECT b.id, b.class_id
    FROM bookings b JOIN classes c ON c.id = b.class_id
    WHERE b.client_id = p_client_id AND b.status = 'confirmed' AND c.scheduled_at > now()
    ORDER BY c.id
  LOOP
    PERFORM 1 FROM classes WHERE id = r.class_id FOR UPDATE;
    UPDATE bookings SET status = 'cancelled', pass_id = NULL WHERE id = r.id;
    PERFORM _promote_waitlist(r.class_id);
  END LOOP;

  DELETE FROM auth.users WHERE id = p_client_id;
END;
$$;

-- Signed-in client deletes their own account. Staff accounts are removed by the owner.
CREATE FUNCTION public.delete_my_account()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF current_user_role() IS DISTINCT FROM 'client' THEN
    RAISE EXCEPTION 'staff_account';
  END IF;
  PERFORM _delete_client(v_uid);
END;
$$;

REVOKE EXECUTE ON FUNCTION public._delete_client(uuid)   FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_my_account()    FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.delete_my_account()    TO authenticated;
