-- Changing a class's capacity (edit screen or dashboard):
--   * can't go below the number of confirmed bookings (would overbook)
--   * going up fills the new spots from the waitlist, charging as usual
-- SECURITY DEFINER because _promote_waitlist is not executable by API roles.

CREATE FUNCTION public._on_class_capacity_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_confirmed integer;
BEGIN
  SELECT COUNT(*) INTO v_confirmed
  FROM bookings WHERE class_id = NEW.id AND status = 'confirmed';

  IF NEW.max_capacity < v_confirmed THEN
    RAISE EXCEPTION 'capacity_below_confirmed'
      USING DETAIL = format('%s clients are already booked', v_confirmed);
  END IF;

  IF NEW.max_capacity > OLD.max_capacity THEN
    PERFORM _promote_waitlist(NEW.id);
  END IF;

  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public._on_class_capacity_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER class_capacity_change
  AFTER UPDATE OF max_capacity ON public.classes
  FOR EACH ROW
  WHEN (NEW.max_capacity IS DISTINCT FROM OLD.max_capacity)
  EXECUTE FUNCTION public._on_class_capacity_change();
