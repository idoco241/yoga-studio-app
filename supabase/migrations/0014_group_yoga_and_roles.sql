-- 0014: default category "Group Yoga" + owner can add/remove instructors

-- Rename the default category; the category_preset_rename trigger (0013)
-- carries the new name over to existing classes.
update public.class_presets set name = 'Group Yoga'
 where kind = 'category' and name = 'Group Lesson';

alter table public.classes alter column category set default 'Group Yoga';

-- Owner turns a client into an instructor, or an instructor back into a client.
-- Owners can't be changed here (nor can the caller change themselves).
-- An instructor who still teaches upcoming classes can't be removed until
-- those classes are given to someone else (has_upcoming_classes, DETAIL = count).
create or replace function public.owner_set_role(p_user_id uuid, p_role public.user_role)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_current public.user_role;
  v_upcoming integer;
begin
  if current_user_role() is distinct from 'owner' then
    raise exception 'not_authorized';
  end if;
  if p_role not in ('client', 'instructor') then
    raise exception 'invalid_role';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'cannot_change_self';
  end if;

  select role into v_current from profiles where id = p_user_id for update;
  if not found then raise exception 'user_not_found'; end if;
  if v_current = 'owner' then raise exception 'cannot_change_owner'; end if;
  if v_current = p_role then return; end if;

  if p_role = 'client' then
    select count(*) into v_upcoming from classes
     where instructor_id = p_user_id and scheduled_at > now();
    if v_upcoming > 0 then
      raise exception 'has_upcoming_classes' using detail = v_upcoming::text;
    end if;
  end if;

  update profiles set role = p_role where id = p_user_id;
end;
$$;

revoke execute on function public.owner_set_role(uuid, public.user_role) from public, anon;
grant execute on function public.owner_set_role(uuid, public.user_role) to authenticated;
