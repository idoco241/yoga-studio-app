-- Editable presets for the class form: categories and lesson names.
-- classes.category keeps storing the category NAME as text; renaming a
-- category preset renames it on every class too.

CREATE TABLE public.class_presets (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind        text NOT NULL CHECK (kind IN ('category', 'title')),
  name        text NOT NULL CHECK (length(btrim(name)) > 0),
  sort_order  integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, name)
);

ALTER TABLE public.class_presets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "class_presets: authenticated read"
  ON public.class_presets FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "class_presets: staff insert"
  ON public.class_presets FOR INSERT
  WITH CHECK (public.current_user_role() IN ('owner', 'instructor'));

CREATE POLICY "class_presets: staff update"
  ON public.class_presets FOR UPDATE
  USING (public.current_user_role() IN ('owner', 'instructor'))
  WITH CHECK (public.current_user_role() IN ('owner', 'instructor'));

CREATE POLICY "class_presets: staff delete"
  ON public.class_presets FOR DELETE
  USING (public.current_user_role() IN ('owner', 'instructor'));

REVOKE ALL ON public.class_presets FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.class_presets TO authenticated;

INSERT INTO public.class_presets (kind, name, sort_order) VALUES
  ('category', 'Group Lesson',   1),
  ('category', 'Private Lesson', 2),
  ('category', 'Special',        3),
  ('title',    'YIN Yoga',       1),
  ('title',    'Yoga',           2),
  ('title',    'Weights Yoga',   3);

-- Categories are now free text chosen from the presets
ALTER TABLE public.classes DROP CONSTRAINT classes_category_check;
UPDATE public.classes SET category = CASE category
  WHEN 'specialty' THEN 'Special'
  ELSE 'Group Lesson'
END;
ALTER TABLE public.classes ALTER COLUMN category SET DEFAULT 'Group Lesson';

-- Renaming a category preset renames it on the classes that use it
CREATE FUNCTION public._on_category_preset_rename()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE classes SET category = NEW.name WHERE category = OLD.name;
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public._on_category_preset_rename() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER category_preset_rename
  AFTER UPDATE OF name ON public.class_presets
  FOR EACH ROW
  WHEN (NEW.kind = 'category' AND NEW.name IS DISTINCT FROM OLD.name)
  EXECUTE FUNCTION public._on_category_preset_rename();
