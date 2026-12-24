-- Only instructors managing their own courses can change metadata and visibility.
revoke update, delete on public.courses from public, anon, authenticated;
grant update (title, description, is_active), delete on public.courses to authenticated;

create policy instructor_update_course on public.courses for update to authenticated
using (teacher_id = (select auth.uid()) and portal_private.teaches(id))
with check (teacher_id = (select auth.uid()) and portal_private.teaches(id)
    and title is not null and title ~ '[^[:space:]]');

-- Existing RESTRICT foreign keys protect courses with modules or enrollments.
create policy instructor_delete_empty_course on public.courses for delete to authenticated
using (teacher_id = (select auth.uid()) and portal_private.teaches(id));
