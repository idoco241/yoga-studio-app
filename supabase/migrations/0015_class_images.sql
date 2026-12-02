-- 0015: a picture per class (shown on the class page and in the Classes list)
--
-- classes.image_url is either
--   'preset:1' .. 'preset:3'  → one of the studio photos bundled in the app
--   a public URL               → a photo staff uploaded to the class-images bucket
--   null                       → no picture (plain placeholder)

-- Existing and new classes start with the first studio photo
alter table public.classes add column if not exists image_url text default 'preset:1';

-- Return image_url from the two read functions (the return type changes, so drop first)
drop function if exists public.get_classes_for_date(timestamptz, timestamptz);
create function public.get_classes_for_date(start_ts timestamptz, end_ts timestamptz)
returns table(id uuid, title text, description text, category text, scheduled_at timestamptz,
              duration_minutes integer, max_capacity integer, location text, instructor_name text,
              confirmed_count integer, my_booking_id uuid, my_booking_status text, image_url text)
language sql stable security definer
set search_path to 'public'
as $$
  select
    c.id, c.title, c.description, c.category, c.scheduled_at,
    c.duration_minutes, c.max_capacity, c.location,
    p.display_name as instructor_name,
    count(b.id) filter (where b.status = 'confirmed')::integer as confirmed_count,
    mb.id   as my_booking_id,
    mb.status::text as my_booking_status,
    c.image_url
  from   classes  c
  join   profiles p  on p.id = c.instructor_id
  left join bookings b  on b.class_id = c.id
  left join bookings mb on mb.class_id = c.id and mb.client_id = auth.uid()
  where  c.scheduled_at >= start_ts and c.scheduled_at <= end_ts
  group by c.id, p.display_name, mb.id, mb.status
  order by c.scheduled_at;
$$;

drop function if exists public.get_class_by_id(uuid);
create function public.get_class_by_id(p_class_id uuid)
returns table(id uuid, title text, description text, category text, scheduled_at timestamptz,
              duration_minutes integer, max_capacity integer, location text, instructor_name text,
              confirmed_count integer, my_booking_id uuid, my_booking_status text, image_url text)
language sql stable security definer
set search_path to 'public'
as $$
  select
    c.id, c.title, c.description, c.category, c.scheduled_at,
    c.duration_minutes, c.max_capacity, c.location,
    p.display_name as instructor_name,
    count(b.id) filter (where b.status = 'confirmed')::integer as confirmed_count,
    mb.id   as my_booking_id,
    mb.status::text as my_booking_status,
    c.image_url
  from   classes  c
  join   profiles p  on p.id = c.instructor_id
  left join bookings b  on b.class_id = c.id
  left join bookings mb on mb.class_id = c.id and mb.client_id = auth.uid()
  where  c.id = p_class_id
  group by c.id, p.display_name, mb.id, mb.status;
$$;

revoke execute on function public.get_classes_for_date(timestamptz, timestamptz) from public;
revoke execute on function public.get_class_by_id(uuid) from public;
grant execute on function public.get_classes_for_date(timestamptz, timestamptz) to anon, authenticated;
grant execute on function public.get_class_by_id(uuid) to anon, authenticated;

-- Uploaded class photos: anyone can view (public bucket), only staff can add or remove.
-- 5 MB limit, images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('class-images', 'class-images', true, 5242880, array['image/jpeg', 'image/png', 'image/heic', 'image/webp'])
on conflict (id) do nothing;

create policy "staff upload class images" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'class-images' and public.current_user_role() in ('owner', 'instructor'));

create policy "staff delete class images" on storage.objects
  for delete to authenticated
  using (bucket_id = 'class-images' and public.current_user_role() in ('owner', 'instructor'));
