-- Preserve visibility of all existing records. An inactive parent hides its descendants.
alter table public.modules add column is_active boolean not null default true;
alter table public.lessons add column is_active boolean not null default true;
alter table public.users add column portal_enabled boolean not null default true;

-- The existing instructor_edit_student policy limits profile updates to enrolled students.
grant update (portal_enabled) on public.users to authenticated;
grant update (is_active), delete on public.modules, public.lessons to authenticated;

-- Avoid recursion through the instructor's roster policy on public.users.
create function portal_private.student_enabled() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.users u
    where u.user_id=auth.uid() and lower(u.role)='student' and u.portal_enabled)
$$;
revoke all on function portal_private.student_enabled() from public,anon;
grant execute on function portal_private.student_enabled() to authenticated;

-- All downstream course, submission and storage policies rely on this enrollment visibility.
alter policy portal_roster on public.enrollments using (
  (student_id = (select auth.uid()) and (select portal_private.student_enabled()))
  or portal_private.teaches(course_id)
);

alter policy portal_read on public.modules using (
  exists (select 1 from public.courses c where c.id=modules.course_id)
  and (is_active or portal_private.teaches(course_id))
);
alter policy portal_read on public.lessons using (
  exists (select 1 from public.modules m where m.id=lessons.module_id
    and (lessons.is_active or portal_private.teaches(m.course_id)))
);

-- Keep RESTRICT foreign keys. No automatic deletion of lessons, materials or work.
create policy instructor_delete_empty_module on public.modules for delete to authenticated
using (portal_private.teaches(course_id));
create policy instructor_delete_empty_lesson on public.lessons for delete to authenticated
using (exists (select 1 from public.modules m where m.id=lessons.module_id and portal_private.teaches(m.course_id)));
