-- courses.id is the enrollment key. Keep the existing ttile spelling.
create schema if not exists portal_private;
revoke all on schema portal_private from public, anon;
grant usage on schema portal_private to authenticated;

create function portal_private.teaches(target bigint)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.courses c
    join public.users u on u.user_id = c.user_id
    where c.id = target and c.user_id = auth.uid()
      and lower(u.role) in ('teacher','admin')
  )
$$;
revoke all on function portal_private.teaches(bigint) from public, anon;
grant execute on function portal_private.teaches(bigint) to authenticated;

grant select on public.users, public.enrollments, public.courses to authenticated;
create policy portal_profile on public.users for select to authenticated
using (user_id = (select auth.uid()));
create policy portal_roster on public.enrollments for select to authenticated
using (student_id = (select auth.uid()) or portal_private.teaches(course_id));
create policy portal_courses on public.courses for select to authenticated
using (portal_private.teaches(id) or (
  is_active and exists (
    select 1 from public.enrollments e
    where e.course_id = courses.id and e.student_id = (select auth.uid())
      and lower(e.status) = 'active'
  )
));
