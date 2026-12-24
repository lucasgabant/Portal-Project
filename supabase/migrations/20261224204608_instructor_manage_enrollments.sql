-- Contact details do not change the Auth identity used for login and recovery.
alter table public.users add column contact_email text
  check (contact_email is null or (length(contact_email) <= 254 and
    contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'));

revoke update on public.users from public, anon, authenticated;
grant update (user_name, contact_email) on public.users to authenticated;
create policy instructor_edit_student on public.users for update to authenticated
using (lower(role) = 'student' and exists (
    select 1 from public.enrollments e where e.student_id = users.user_id
      and portal_private.teaches(e.course_id)
  ))
with check (lower(role) = 'student' and exists (
    select 1 from public.enrollments e where e.student_id = users.user_id
      and portal_private.teaches(e.course_id)
  )
  and user_name ~ '[^[:space:]]' and user_name is not null and length(user_name) <= 150
);

-- A teacher can only change the status of a row in one of their own courses.
revoke update, delete on public.enrollments from public, anon, authenticated;
grant update (status), delete on public.enrollments to authenticated;
create policy instructor_change_status on public.enrollments for update to authenticated
using (portal_private.teaches(course_id))
with check (portal_private.teaches(course_id) and status in ('active','pending','inactive','completed'));
create policy instructor_remove_enrollment on public.enrollments for delete to authenticated
using (portal_private.teaches(course_id));
