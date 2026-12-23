-- Only the authenticated instructor can create a course for their own account.
revoke insert, truncate on public.courses from public, anon, authenticated;
grant insert (teacher_id, title, description, is_active) on public.courses to authenticated;

create policy portal_create_course on public.courses
for insert to authenticated with check (
  teacher_id = (select auth.uid()) and exists (
    select 1 from public.users u
    where u.user_id = (select auth.uid()) and lower(u.role) in ('teacher','admin')
  )
  and title is not null and title ~ '[^[:space:]]'
);

-- INSERT RETURNING must see the new row before the stable teaches() lookup can find it.
create policy portal_read_own_course on public.courses
for select to authenticated using (
  teacher_id = (select auth.uid()) and exists (
    select 1 from public.users u
    where u.user_id = (select auth.uid()) and lower(u.role) in ('teacher','admin')
  )
);
